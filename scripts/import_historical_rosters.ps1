$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSCommandPath)
$teamCodes = [ordered]@{
  'ADAMSON UNIVERSITY'='ADU'; 'ATENEO DE MANILA'='ADMU'; 'DE LA SALLE UNIVERSITY'='DLSU';
  'FAR EASTERN UNIVERSITY'='FEU'; 'NATIONAL UNIVERSITY'='NU'; 'UNIVERSITY OF THE EAST'='UE';
  'UNIVERSITY OF THE PHILIPPINES'='UP'; 'UNIVERSITY OF SANTO TOMAS'='UST'
}
$urls = @{}
foreach($s in 72..76){ $urls[$s] = "https://pinoybasketballmiscellany.blogspot.com/2025/07/uaap-season-$s-mens-basketball-rosters.html" }
# Published roster pages can contain reserve/junior-era names that were not
# senior-division appearances. Keep these explicit season corrections separate
# from the source import so they are auditable.
$exclude = @{ 73 = @('ADMU|K. Ravena', 'UST|K. Abdul') }

function Clean([string]$value){
  $v = [System.Net.WebUtility]::HtmlDecode($value)
  $v = $v -replace '<[^>]+>', ' '
  return (($v -replace '\s+', ' ').Trim())
}
function ShortName([string]$name){
  $n = ($name -replace '\s*\([^)]*\)', '' -replace '[©†‡]', '').Trim()
  $parts = $n -split '\s+'
  if($parts.Count -lt 2){ return $n }
  $surname = $parts[-1]
  if($surname -match '^(Jr\.?|Sr\.?|II|III|IV)$' -and $parts.Count -gt 2){ $surname = $parts[-2] }
  return (($parts[0].Substring(0,1).ToUpper()) + '. ' + $surname)
}

foreach($season in 72..76){
  $html = (Invoke-WebRequest -UseBasicParsing $urls[$season]).Content
  $rows = [regex]::Matches($html, '<tr[\s\S]*?</tr>') | ForEach-Object { $_.Value }
  $teams = [ordered]@{}
  $current = $null
  foreach($row in $rows){
    $cells = @([regex]::Matches($row, '<td[^>]*>([\s\S]*?)</td>') | ForEach-Object { Clean $_.Groups[1].Value })
    if($cells.Count -eq 0){ continue }
    $first = $cells[0]
    foreach($label in $teamCodes.Keys){
      if($first -match [regex]::Escape($label)) { $current = $teamCodes[$label]; if(!$teams.Contains($current)){ $teams[$current] = @() }; break }
    }
    if(!$current -or $cells.Count -lt 6){ continue }
    $start = 0
    if($cells.Count -gt 1 -and $cells[1] -match '^Players$'){ $start = 6 }
    for($i=$start; $i+5 -lt $cells.Count; $i += 6){
      $number,$name,$position,$height,$year,$school = $cells[$i..($i+5)]
      if(!$name -or $name -match 'Head Coach|Players|SENIORS|JUNIORS|Coach'){ continue }
      if($number -notmatch '^(\-|\d+)'){ continue }
      $cleanName = ($name -replace '\s*\(c\)$','').Trim()
      $entry = [ordered]@{
        short_name = (ShortName $cleanName); name = $cleanName; position = $position; height = $height;
        year = $year; school = $school; jersey = $number; status = 'Listed on the published roster'
      }
      $teams[$current] = @($teams[$current]) + @($entry)
    }
  }
  # De-duplicate exact repeated rows while retaining every distinct player.
  foreach($code in @($teams.Keys)){
    $seen = @{}; $unique = @()
    foreach($p in @($teams[$code])){
      $key = [string]$p['short_name']
      if(!$seen.ContainsKey($key)){ $seen[$key] = $true; $unique += $p }
    }
    $teams[$code] = $unique
  }
  foreach($excludedId in @($exclude[$season])){
    $parts = $excludedId -split '\|', 2
    if($teams.Contains($parts[0])){ $teams[$parts[0]] = @($teams[$parts[0]] | Where-Object { $_.short_name -ne $parts[1] }) }
  }
  $roster = [ordered]@{ source=$urls[$season]; source_label='Pinoy Basketball Miscellany published roster'; teams=$teams }
  $folder = Join-Path $root "data/s$season"
  $roster | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $folder 'roster.json') -Encoding utf8
  $seasonPath = Join-Path $folder 'season.json'
  $cfg = Get-Content $seasonPath -Raw | ConvertFrom-Json
  $published = @()
  foreach($code in $teams.Keys){ foreach($p in $teams[$code]){
    $published += [ordered]@{ id="$code|$($p.short_name)"; team=$code; short_name=$p.short_name; name=$p.name; position=$p.position; year=$p.year; status=$p.status; source=$urls[$season] }
  }}
  $cfg.published_players = $published
  $cfg | ConvertTo-Json -Depth 12 | Set-Content $seasonPath -Encoding utf8
  Write-Output "Season $season imported $($published.Count) roster entries"
}
