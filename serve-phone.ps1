# Serves the site to a phone on the same Wi-Fi, so a change can be tried there before it is published.
# Double-click serve-phone.cmd to start it. By hand: powershell -NoProfile -ExecutionPolicy Bypass -File serve-phone.ps1
# Windows asks once whether PowerShell may use the network: allow it for private networks. Stop with Ctrl+C.
# Only this folder can be read, and nothing can be changed through it.
param([int]$Port = 8780, [string]$Root = $PSScriptRoot, [int]$Workers = 12)

$Root = [IO.Path]::GetFullPath($Root).TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
# Windows keeps some ports for itself, and another program may hold one: take the first that is free
$listener = $null
foreach ($try in @($Port, 8790, 8888, 5500, 3000, 0)) {
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Any, $try)
        $listener.Start()
        $Port = $listener.LocalEndpoint.Port
        break
    } catch { Write-Host "Port $try can't be used: $($_.Exception.Message)"; $listener = $null }
}
if (-not $listener) { throw 'No port could be opened.' }

$worker = {
    param($listener, $Root)
    $mime = @{
        '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
        '.json' = 'application/json; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'
        '.webp' = 'image/webp'; '.mp3' = 'audio/mpeg'; '.mp4' = 'video/mp4'
    }
    while ($true) {
        try { $client = $listener.AcceptTcpClient() } catch { break }
        try {
            $client.ReceiveTimeout = 5000; $client.SendTimeout = 30000
            $net = $client.GetStream()
            $reader = New-Object IO.StreamReader($net, [Text.Encoding]::ASCII)
            $request = $reader.ReadLine(); $range = ''
            while ($line = $reader.ReadLine()) { if ($line -match '^range:\s*(.+)$') { $range = $Matches[1] } }
            $method, $target = ([string]$request).Split(' ')[0, 1]
            $rel = [Uri]::UnescapeDataString(([string]$target).Split('?')[0].TrimStart('/'))
            if ($rel -eq '') { $rel = 'index.html' }
            $full = [IO.Path]::GetFullPath([IO.Path]::Combine($Root, $rel))
            $hidden = $rel -match '(^|[\\/])\.'
            if ($method -notin 'GET', 'HEAD' -or $hidden -or -not $full.StartsWith($Root) -or -not [IO.File]::Exists($full)) {
                $head = "HTTP/1.1 404 Not Found`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"
                $bytes = [Text.Encoding]::ASCII.GetBytes($head); $net.Write($bytes, 0, $bytes.Length)
            } else {
                $body = [IO.File]::ReadAllBytes($full)
                $type = $mime[[IO.Path]::GetExtension($full).ToLower()]; if (-not $type) { $type = 'application/octet-stream' }
                $from = 0; $to = $body.Length - 1; $status = '200 OK'; $extra = ''
                # Safari plays music and films only from a server that can send a part of a file
                if ($range -match '^bytes=(\d*)-(\d*)$' -and $body.Length) {
                    if ($Matches[1]) { $from = [int]$Matches[1]; if ($Matches[2]) { $to = [Math]::Min([int]$Matches[2], $to) } }
                    elseif ($Matches[2]) { $from = [Math]::Max(0, $body.Length - [int]$Matches[2]) }
                    if ($from -gt $to) { $from = 0; $to = $body.Length - 1 }
                    else { $status = '206 Partial Content'; $extra = "Content-Range: bytes $from-$to/$($body.Length)`r`n" }
                }
                $length = $to - $from + 1
                $head = "HTTP/1.1 $status`r`nContent-Type: $type`r`nContent-Length: $length`r`nAccept-Ranges: bytes`r`n${extra}Cache-Control: no-store`r`nConnection: close`r`n`r`n"
                $bytes = [Text.Encoding]::ASCII.GetBytes($head); $net.Write($bytes, 0, $bytes.Length)
                if ($method -eq 'GET' -and $length -gt 0) { $net.Write($body, $from, $length) }
            }
            $net.Flush()
        } catch {} finally { $client.Close() }
    }
}

$pool = [runspacefactory]::CreateRunspacePool(1, $Workers)
$pool.Open()
$jobs = foreach ($i in 1..$Workers) {
    $ps = [powershell]::Create(); $ps.RunspacePool = $pool
    [void]$ps.AddScript($worker).AddArgument($listener).AddArgument($Root)
    [void]$ps.BeginInvoke(); $ps
}
Write-Host 'On the phone, on the same Wi-Fi, open one of these in Safari (usually the one that starts with 192.168):'
[Net.Dns]::GetHostAddresses([Net.Dns]::GetHostName()) | Where-Object { $_.AddressFamily -eq 'InterNetwork' -and "$_" -notlike '127.*' } | ForEach-Object { Write-Host "  http://${_}:$Port/" }
try { while ($true) { Start-Sleep -Milliseconds 500 } }
finally { $listener.Stop(); $pool.Close() }
