param(
  [string]$DestProfile = "ckc-dest",
  [string]$DestAccountId = "875304087144",
  [string]$Region = "ap-south-1",
  [string]$InstanceName = "ckc-prod-ap-south-1",
  [string]$StaticIpName = "ckc-prod-static-ip",
  [string]$KeyPairName = "ckc-aws-mumbai-dest-key",
  [string]$SshKeyPath = "$env:USERPROFILE\.ssh\ckc-aws-mumbai-dest"
)

$ErrorActionPreference = "Stop"

# 1. Generate destination SSH keypair if missing & import into Lightsail
if (-not (Test-Path $SshKeyPath)) {
  ssh-keygen -t ed25519 -f $SshKeyPath -N '""' -C "ckc-aws-mumbai-dest" | Out-Null
}
$pubKey = (Get-Content -Raw "$SshKeyPath.pub").Trim()
$ErrorActionPreference = "Continue"
aws lightsail get-key-pair --key-pair-name $KeyPairName --profile $DestProfile --region $Region 2>$null | Out-Null
$keyMissing = ($LASTEXITCODE -ne 0)
$ErrorActionPreference = "Stop"
if ($keyMissing) {
  aws lightsail import-key-pair --key-pair-name $KeyPairName --public-key-base64 $pubKey --profile $DestProfile --region $Region | Out-Null
}

# 2. Create Lightsail small_3_1 (Ubuntu 24.04) if missing
$ErrorActionPreference = "Continue"
aws lightsail get-instance --instance-name $InstanceName --profile $DestProfile --region $Region 2>$null | Out-Null
$instMissing = ($LASTEXITCODE -ne 0)
$ErrorActionPreference = "Stop"
if ($instMissing) {
  aws lightsail create-instances `
    --instance-names $InstanceName `
    --availability-zone "${Region}a" `
    --blueprint-id "ubuntu_24_04" `
    --bundle-id "small_3_1" `
    --key-pair-name $KeyPairName `
    --tags "key=Project,value=chess-knight-club" "key=Environment,value=prod" "key=Owner,value=ckc-founder" `
    --profile $DestProfile `
    --region $Region | Out-Null
}

# 3. Wait until running
for ($i = 0; $i -lt 36; $i++) {
  $st = (aws lightsail get-instance-state --instance-name $InstanceName --profile $DestProfile --region $Region --output json | ConvertFrom-Json).state.name
  if ($st -eq "running") { break }
  Start-Sleep -Seconds 5
}

# 4. Allocate & attach Static IP
$ErrorActionPreference = "Continue"
aws lightsail get-static-ip --static-ip-name $StaticIpName --profile $DestProfile --region $Region 2>$null | Out-Null
$ipMissing = ($LASTEXITCODE -ne 0)
$ErrorActionPreference = "Stop"
if ($ipMissing) {
  aws lightsail allocate-static-ip --static-ip-name $StaticIpName --profile $DestProfile --region $Region | Out-Null
}
$ipInfo = (aws lightsail get-static-ip --static-ip-name $StaticIpName --profile $DestProfile --region $Region --output json | ConvertFrom-Json).staticIp
if (-not $ipInfo.isAttached) {
  aws lightsail attach-static-ip --static-ip-name $StaticIpName --instance-name $InstanceName --profile $DestProfile --region $Region | Out-Null
  $ipInfo = (aws lightsail get-static-ip --static-ip-name $StaticIpName --profile $DestProfile --region $Region --output json | ConvertFrom-Json).staticIp
}

# 5. Lock Lightsail firewall to 22, 80, 443 ONLY
aws lightsail put-instance-public-ports `
  --instance-name $InstanceName `
  --port-infos "fromPort=22,toPort=22,protocol=TCP" "fromPort=80,toPort=80,protocol=TCP" "fromPort=443,toPort=443,protocol=TCP" `
  --profile $DestProfile `
  --region $Region | Out-Null

# 6. Create least-privilege IAM user ckc-s3-backend scoped ONLY to the 3 CKC S3 buckets
$ErrorActionPreference = "Continue"
aws iam get-user --user-name ckc-s3-backend --profile $DestProfile 2>$null | Out-Null
$userMissing = ($LASTEXITCODE -ne 0)
$ErrorActionPreference = "Stop"
if ($userMissing) {
  aws iam create-user --user-name ckc-s3-backend --tags "Key=Project,Value=chess-knight-club" "Key=Environment,Value=prod" --profile $DestProfile | Out-Null
}
$policyDoc = @{
  Version = "2012-10-17"
  Statement = @(
    @{
      Sid = "CkcBucketsList"
      Effect = "Allow"
      Action = @("s3:ListBucket", "s3:GetBucketLocation")
      Resource = @(
        "arn:aws:s3:::ckc-frontend-web-$DestAccountId",
        "arn:aws:s3:::ckc-public-media-$DestAccountId",
        "arn:aws:s3:::ckc-private-docs-$DestAccountId"
      )
    },
    @{
      Sid = "CkcBucketsObjects"
      Effect = "Allow"
      Action = @("s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:AbortMultipartUpload")
      Resource = @(
        "arn:aws:s3:::ckc-frontend-web-$DestAccountId/*",
        "arn:aws:s3:::ckc-public-media-$DestAccountId/*",
        "arn:aws:s3:::ckc-private-docs-$DestAccountId/*"
      )
    }
  )
} | ConvertTo-Json -Depth 6 -Compress
$pFile = [System.IO.Path]::GetTempFileName()
[System.IO.File]::WriteAllText($pFile, $policyDoc)
aws iam put-user-policy --user-name ckc-s3-backend --policy-name ckc-s3-buckets-least-privilege --policy-document "file://$pFile" --profile $DestProfile
Remove-Item -Force $pFile -ErrorAction SilentlyContinue

Write-Output "DEST_STATIC_IP=$($ipInfo.ipAddress)"
