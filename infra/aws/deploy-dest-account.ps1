param(
  [string]$SourceProfile = "Aman-Kumar-TeamIdentityDelegatedAdmin",
  [string]$DestProfile = "ckc-dest",
  [string]$DestAccountId = "875304087144",
  [string]$Region = "ap-south-1",
  [string]$SourceHost = "ubuntu@16.4.182.140",
  [string]$SourceSshKey = "$env:USERPROFILE\.ssh\ckc-aws-mumbai",
  [string]$DestSshKey = "$env:USERPROFILE\.ssh\ckc-aws-mumbai-dest",
  [string]$AlertEmail = "kdmoxofficial@gmail.com",
  [switch]$Apply
)

$ErrorActionPreference = "Stop"

$ident = aws sts get-caller-identity --profile $DestProfile --output json | ConvertFrom-Json
if ($ident.Account -ne $DestAccountId) {
  throw "Profile '$DestProfile' resolved to account $($ident.Account), expected $DestAccountId"
}

$buckets = @(
  "ckc-frontend-web-$DestAccountId",
  "ckc-public-media-$DestAccountId",
  "ckc-private-docs-$DestAccountId"
)

if (-not $Apply) {
  Write-Output "DRY-RUN READY for destination account $DestAccountId ($Region) via profile $DestProfile"
  Write-Output "Planned buckets: $($buckets -join ', ')"
  Write-Output "Planned compute: Lightsail small_3_1 (2 vCPU, 2 GB RAM, 60 GB SSD) + Static IP + ports 22/80/443"
  Write-Output "Re-run with -Apply after explicit user approval."
  exit 0
}

# 1. Provision private S3 buckets with BlockPublicAccess and standard CKC tags
foreach ($b in $buckets) {
  $ErrorActionPreference = "Continue"
  aws s3api head-bucket --bucket $b --profile $DestProfile --region $Region 2>$null | Out-Null
  $bucketMissing = ($LASTEXITCODE -ne 0)
  $ErrorActionPreference = "Stop"
  if ($bucketMissing) {
    aws s3api create-bucket --bucket $b --region $Region --create-bucket-configuration LocationConstraint=$Region --profile $DestProfile | Out-Null
  }
  aws s3api put-public-access-block --bucket $b --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true" --profile $DestProfile --region $Region
  aws s3api put-bucket-tagging --bucket $b --tagging "TagSet=[{Key=Project,Value=chess-knight-club},{Key=Environment,Value=prod},{Key=Owner,Value=ckc-founder}]" --profile $DestProfile --region $Region
}
aws s3api put-bucket-versioning --bucket "ckc-private-docs-$DestAccountId" --versioning-configuration Status=Enabled --profile $DestProfile --region $Region

# 2. Provision $20/mo AWS Budget spend guard
$budgetJson = @{
  BudgetName = "ckc-monthly-spend-guard"
  BudgetLimit = @{ Amount = "20"; Unit = "USD" }
  CostTypes = @{ IncludeCredit = $true; IncludeTax = $true; IncludeSubscription = $true }
  TimeUnit = "MONTHLY"
  BudgetType = "COST"
} | ConvertTo-Json -Depth 5 -Compress
$notifJson = @(
  @{ Notification = @{ NotificationType = "ACTUAL"; ComparisonOperator = "GREATER_THAN"; Threshold = 75; ThresholdType = "PERCENTAGE" }; Subscribers = @(@{ SubscriptionType = "EMAIL"; Address = $AlertEmail }) },
  @{ Notification = @{ NotificationType = "FORECASTED"; ComparisonOperator = "GREATER_THAN"; Threshold = 100; ThresholdType = "PERCENTAGE" }; Subscribers = @(@{ SubscriptionType = "EMAIL"; Address = $AlertEmail }) }
) | ConvertTo-Json -Depth 6 -Compress

$bFile = [System.IO.Path]::GetTempFileName()
$nFile = [System.IO.Path]::GetTempFileName()
[System.IO.File]::WriteAllText($bFile, $budgetJson)
[System.IO.File]::WriteAllText($nFile, $notifJson)
aws budgets create-budget --account-id $DestAccountId --budget "file://$bFile" --notifications-with-subscribers "file://$nFile" --profile $DestProfile --region us-east-1 2>$null
Remove-Item -Force $bFile, $nFile -ErrorAction SilentlyContinue

# 3. Sync website build and public media buckets from existing source S3 / dist
aws s3 sync dist/assets "s3://ckc-frontend-web-$DestAccountId/assets" --profile $DestProfile --region $Region --delete --cache-control "public, max-age=31536000, immutable"
aws s3 sync dist/images "s3://ckc-frontend-web-$DestAccountId/images" --profile $DestProfile --region $Region --delete --cache-control "public, max-age=604800"
aws s3 sync dist "s3://ckc-frontend-web-$DestAccountId" --profile $DestProfile --region $Region --exclude "assets/*" --exclude "images/*" --cache-control "public, max-age=60, must-revalidate"

$tmpMedia = Join-Path $env:TEMP "ckc-media-xfer"
New-Item -ItemType Directory -Force -Path $tmpMedia | Out-Null
aws s3 sync "s3://ckc-public-media-473942644973" $tmpMedia --profile $SourceProfile --region $Region
aws s3 sync $tmpMedia "s3://ckc-public-media-$DestAccountId" --profile $DestProfile --region $Region --cache-control "public, max-age=31536000, immutable"
Remove-Item -Recurse -Force $tmpMedia -ErrorAction SilentlyContinue

Write-Output "DEST_STORAGE_AND_BUDGET_PROVISIONED_OK"
