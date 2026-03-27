param(
    [Parameter(Mandatory=$true)]
    [string]$RenderUrl
)

Write-Host "`n🔧 Updating .env.production with backend URL..." -ForegroundColor Cyan

$envContent = @"
REACT_APP_SUPABASE_URL=https://xwyyquoetdtrifodtoqj.supabase.co
REACT_APP_SUPABASE_ANON=sb_publishable_XR6q16NFXEhKV8TZMTUjFw_tu9s8wlS
REACT_APP_BACKEND_URL=$RenderUrl
"@

Set-Content -Path ".env.production" -Value $envContent -Encoding UTF8
Write-Host "✅ .env.production updated — BACKEND_URL set to: $RenderUrl" -ForegroundColor Green

Write-Host "`n🚀 Building and deploying to GitHub Pages..." -ForegroundColor Cyan
npm run deploy

Write-Host "`n✅ Done! Your game is live at: https://sanmithlaksh.github.io/MYSTIC_Vault" -ForegroundColor Green
