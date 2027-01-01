$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$all = @{}
foreach($season in 72..76){
  $path = Join-Path $root "data/s$season/roster.json"
  if(!(Test-Path $path)){ continue }
  $r = Get-Content $path -Raw | ConvertFrom-Json
  foreach($team in $r.teams.psobject.Properties){
    foreach($p in $team.Value){
      $key = (($p.name -replace '[^A-Za-z0-9]','').ToLower())
      if(!$key){ continue }
      if(!$all.ContainsKey($key)){ $all[$key] = @() }
      $all[$key] += [pscustomobject]@{ season=$season; id="$($team.Name)|$($p.short_name)" }
    }
  }
}
foreach($season in 72..76){
  $rosterPath = Join-Path $root "data/s$season/roster.json"
  if(!(Test-Path $rosterPath)){ continue }
  $r = Get-Content $rosterPath -Raw | ConvertFrom-Json
  $cfgPath = Join-Path $root "data/s$season/season.json"
  $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
  $published = @()
  foreach($team in $r.teams.psobject.Properties){
    foreach($p in $team.Value){
      $key = (($p.name -replace '[^A-Za-z0-9]','').ToLower())
      $links = [ordered]@{}
      foreach($match in @($all[$key])){ $links[[string]$match.season] = $match.id }
      $p | Add-Member -NotePropertyName history_ids -NotePropertyValue $links -Force
      $published += [ordered]@{ id="$($team.Name)|$($p.short_name)"; team=$team.Name; short_name=$p.short_name; name=$p.name; position=$p.position; year=$p.year; status=$p.status; source=$r.source; history_ids=$links }
    }
  }
  $r | ConvertTo-Json -Depth 10 | Set-Content $rosterPath -Encoding utf8
  $cfg.published_players = $published
  $cfg | ConvertTo-Json -Depth 14 | Set-Content $cfgPath -Encoding utf8
  Write-Output "Linked historical roster careers for Season $season"
}
