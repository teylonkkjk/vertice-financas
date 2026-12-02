# Inicia a API Oficial da Receita Federal (porta 8080) e o Vertice Financas (porta 3000)
$ErrorActionPreference = "Stop"

$ReceitaDir = "C:\Users\dev.teylonkkjk\Downloads\calculadora-rtc-regime-regular"
$Java25 = "C:\Program Files\Microsoft\jdk-25.0.5.103-hotspot\bin\java.exe"

$tcpClient = New-Object System.Net.Sockets.TcpClient
$portOpen = $false
try {
  $tcpClient.Connect("127.0.0.1", 8080)
  $portOpen = $tcpClient.Connected
} catch {
  $portOpen = $false
} finally {
  $tcpClient.Dispose()
}

if ($portOpen) {
  Write-Host "API Oficial Receita Federal ja esta rodando na porta 8080." -ForegroundColor Cyan
} elseif (Test-Path "$ReceitaDir\target\api-regime-geral.jar") {
  Write-Host "Iniciando API Oficial Receita Federal (porta 8080)..." -ForegroundColor Cyan
  Start-Process -FilePath $Java25 `
    -ArgumentList "-Dspring.profiles.active=offline", "-jar", "target\api-regime-geral.jar" `
    -WorkingDirectory $ReceitaDir `
    -WindowStyle Minimized
} else {
  Write-Warning "JAR da Receita nao encontrado em $ReceitaDir\target\api-regime-geral.jar"
}

Write-Host "Iniciando Vertice Financas (http://localhost:3000)..." -ForegroundColor Green
Set-Location $PSScriptRoot
npm run dev
