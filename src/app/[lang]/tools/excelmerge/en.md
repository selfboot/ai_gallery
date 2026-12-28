## How to merge multiple Excel files into one worksheet

Combine monthly reports, order lists or sign-up sheets by appending their rows. If the Amount column is in C in one file and B in another, both can still land in the same output column.

1. Select multiple `.xlsx`, `.xls` or `.csv` files, or one workbook with several sheets. Uncheck any sheets you want to leave out. Hidden worksheets start unchecked.
2. The first nonblank row is the default header. If a report title is on row 1 and the column names are on row 3, choose the suggested header, enter 3 or click that row number in the source preview. Enter 0 to align a sheet without headers by column letter.
3. Check each **Output column**. Matching ignores case and spaces at either end. Map different names for the same field to one destination. Missing fields stay blank.
4. Review the preview, choose whether to skip repeated headers and possible totals, then select **Merge and verify rows**. Download the XLSX with the **Merged data** and **Row check** worksheets.

**Try the three sample reports.** In Sales-B, change Paid to Amount. Skip repeated headers and possible totals. The eight input rows include one blank, one repeated header and one total. The five remaining records add up to 395 in Amount.

## What if the column names differ or repeat?

Files are appended in the order added. Columns appear in the order first encountered. Blank and duplicate headers get a sheet identifier and a column letter for manual mapping. Two fields on the same sheet cannot share a destination because one would overwrite the other.

To join fields within a row, use [Merge and split Excel columns](/en/tools/excelsplitmerge). To find names missing from one of two lists, use [Compare Excel columns](/en/tools/excelcompare).

## How can I check for missing rows?

Input counts start after the header and end at the last nonblank row. Blank rows inside this range count separately. Titles above the header and trailing empty rows are outside the count. The tool reopens the generated workbook to check the number of rows written from each sheet. The report shows the corresponding output row range. Keep the optional source columns to trace a record to its file, worksheet and original row.

A repeated header must match across the row. The totals option checks the first nonblank cell for Total, Subtotal, Grand Total or the corresponding Chinese labels. Both types are kept by default. Check the column mapping separately from row counts. For duplicate records, use [Remove duplicates in Excel](/en/tools/exceldedupe).

If others will keep updating the merged sheet, [add a drop-down list to the Status column](/en/tools/exceldropdown) and check which values fall outside the list.

## Are formulas, formatting and IDs preserved?

Ordinary numbers stay numeric. Dates use their displayed text. CSV fields stay as text to preserve leading zeros. Formulas use saved values when available and become plain formula text if the result is missing. The output omits original layouts, merged cells, charts and macros. Hidden and filtered rows in selected worksheets are included.

Files stay in your browser. Each file can be up to 20 MB. Each source sheet and the merged table support up to 100,000 data rows and 500,000 cells. Split larger jobs into smaller batches.
