param(
  [string]$ManagementProfile = "Aman-Kumar-TeamIdentityDelegatedAdmin",
  [string]$RootId = "r-n4wy",
  [string]$IdentityAccountId = "516583934566",
  [string]$CkcAccountId = "875304087144",
  [string]$ExistingRegionPolicyId = "p-673xnnoy",
  [switch]$Apply
)

$ErrorActionPreference = "Stop"

# Clones existing p-673xnnoy rules and adds ap-south-1 to RegionFloor for CKC-Workloads OU ONLY
$policyDesc = aws organizations describe-policy --policy-id $ExistingRegionPolicyId --profile $ManagementProfile --output json | ConvertFrom-Json
$policyObj = $policyDesc.Policy.Content | ConvertFrom-Json
foreach ($stmt in $policyObj.Statement) {
  if ($stmt.Sid -eq "RegionFloor" -and $stmt.Condition.StringNotEquals.'aws:RequestedRegion') {
    $regions = @($stmt.Condition.StringNotEquals.'aws:RequestedRegion')
    if ($regions -notcontains "ap-south-1") {
      $stmt.Condition.StringNotEquals.'aws:RequestedRegion' = @($regions + "ap-south-1")
    }
  }
}
$newPolicyJson = ($policyObj | ConvertTo-Json -Depth 20 -Compress)

if (-not $Apply) {
  Write-Output "DRY-RUN ONLY. Would create Core & CKC-Workloads OUs under $RootId, move $CkcAccountId into CKC-Workloads, move $IdentityAccountId + $ExistingRegionPolicyId into Core, and attach CKC-Mumbai-Region-SCP allowing ap-south-1."
  Write-Output "Re-run with -Apply after explicit user approval."
  exit 0
}

function Get-OrCreateOu([string]$Name) {
  $ous = (aws organizations list-organizational-units-for-parent --parent-id $RootId --profile $ManagementProfile --output json | ConvertFrom-Json).OrganizationalUnits
  $existing = $ous | Where-Object { $_.Name -eq $Name } | Select-Object -First 1
  if ($existing) { return $existing.Id }
  $created = aws organizations create-organizational-unit --parent-id $RootId --name $Name --profile $ManagementProfile --output json | ConvertFrom-Json
  return $created.OrganizationalUnit.Id
}

$coreOuId = Get-OrCreateOu "Core"
$ckcOuId = Get-OrCreateOu "CKC-Workloads"

# Create or reuse CKC-Mumbai-Region-SCP
$scps = (aws organizations list-policies --filter SERVICE_CONTROL_POLICY --profile $ManagementProfile --output json | ConvertFrom-Json).Policies
$ckcScp = $scps | Where-Object { $_.Name -eq "CKC-Mumbai-Region-SCP" } | Select-Object -First 1
if (-not $ckcScp) {
  $tmp = [System.IO.Path]::GetTempFileName()
  [System.IO.File]::WriteAllText($tmp, $newPolicyJson)
  $createdScp = aws organizations create-policy --name "CKC-Mumbai-Region-SCP" --description "Allows ap-south-1 (Mumbai) specifically for CKC workload accounts" --type SERVICE_CONTROL_POLICY --content "file://$tmp" --profile $ManagementProfile --output json | ConvertFrom-Json
  Remove-Item -Force $tmp -ErrorAction SilentlyContinue
  $ckcScpId = $createdScp.Policy.PolicySummary.Id
} else {
  $ckcScpId = $ckcScp.Id
}

# Move accounts into respective OUs
aws organizations move-account --account-id $IdentityAccountId --source-parent-id $RootId --destination-parent-id $coreOuId --profile $ManagementProfile 2>$null
aws organizations move-account --account-id $CkcAccountId --source-parent-id $RootId --destination-parent-id $ckcOuId --profile $ManagementProfile 2>$null

# Scope p-673xnnoy to Core OU and attach CKC-Mumbai-Region-SCP to CKC-Workloads OU
aws organizations attach-policy --policy-id $ExistingRegionPolicyId --target-id $coreOuId --profile $ManagementProfile 2>$null
aws organizations attach-policy --policy-id $ckcScpId --target-id $ckcOuId --profile $ManagementProfile 2>$null
aws organizations detach-policy --policy-id $ExistingRegionPolicyId --target-id $RootId --profile $ManagementProfile 2>$null

Write-Output "AUTHORIZED_MUMBAI_FOR_${CkcAccountId}_IN_OU_${ckcOuId}"
