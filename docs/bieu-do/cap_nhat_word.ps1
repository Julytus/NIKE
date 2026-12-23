# Mở báo cáo bằng Word, cập nhật mục lục + danh mục hình vẽ + mọi field, lưu lại và xuất PDF cạnh file docx.
# Chạy: powershell -ExecutionPolicy Bypass -File docs/bieu-do/cap_nhat_word.ps1
$ErrorActionPreference = 'Stop'
$docx = (Resolve-Path (Join-Path $PSScriptRoot '..\bao-cao\bao-cao-do-an.docx')).Path
$pdf = [System.IO.Path]::ChangeExtension($docx, '.pdf')

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($docx)
    $doc.Fields.Update() | Out-Null
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
    $doc.Repaginate()
    foreach ($toc in $doc.TablesOfContents) { $toc.UpdatePageNumbers() }
    $doc.Save()
    $doc.ExportAsFixedFormat($pdf, 17)   # 17 = wdExportFormatPDF
    Write-Output ("Số trang: " + $doc.ComputeStatistics(2))
    Write-Output ("Số mục lục/danh mục: " + $doc.TablesOfContents.Count)
    $doc.Close()
    Write-Output "Đã lưu $docx và xuất $pdf"
}
finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
