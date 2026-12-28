## How do I create a drop-down list in Excel?

You can use Data Validation in Excel without uploading a file. To give 100 tasks the same three status choices, follow these steps.

1. In the same worksheet, enter Pending, In progress and Completed in `E2:E4`, one per cell.
2. Select `B2:B101` for the status entries, leaving out the header in row 1. Open **Data → Data Validation**.
3. Set **Allow** to **List**, enter `=$E$2:$E$4` in **Source**, check **In-cell dropdown** and select **OK**.
4. Select `B2` and click the arrow to try the list. To block typed entries outside the list, choose **Stop** on the **Error Alert** tab. [Microsoft’s drop-down list guide](https://support.microsoft.com/en-us/excel/get-started/create-a-drop-down-list) covers Windows, Mac and the web.

## How do I download an Excel template with a drop-down list?

Choose **New template** and click **Download Excel template**. On the Entries sheet, column A is Item, B defaults to Status and C is Notes. The 100 cells in `B2:B101` offer Pending, In progress and Completed. The file starts blank even if you tried a choice in the preview. For 500 entries, change the last row to 501 before downloading.

To use your own choices, enter one per line or paste a column from Excel. The generator trims surrounding spaces, skips blank lines and removes duplicates regardless of case. It keeps the first spelling and the original order. Enable **Also split on commas** for comma-separated text. Leave it off if a choice contains a comma.

## How do I add or edit a drop-down list in an existing workbook?

Choose **Existing workbook**, open the file and select a worksheet, column and row range. If the range already has data validation, adjust the range or confirm that you want to replace the rules inside it. Click **Download workbook copy**. Your original file stays unchanged, and the copy keeps existing cell values.

To rename a choice, edit it on the new Options sheet. For example, changing `A3` in the default template from In progress to Under review updates the menu. Cells that already say In progress keep that value. The list uses a fixed range, so typing below the last choice won’t extend it. To add choices, update the list in the generator and download a fresh copy.

## How can I find existing values outside the list?

The tool compares **displayed values** in the selected range. It skips blanks and ignores case, but leading and trailing spaces in existing cells count. Cell errors and formulas without a cached result are marked as unverified. The preview shows up to 50 issues. Choose **Download report** to see the worksheet name, cell address, displayed value and reason for every issue.

If the existing values are valid choices, click **Include existing values** to add them to the list. To build the list entirely from this column, click **Clear** first. For stray spaces, try the [Excel field cleaner](/en/tools/excelclean). If your entries are spread across several files, [merge the Excel workbooks](/en/tools/excelmerge) before adding a drop-down to the combined sheet.

After using a drop-down to standardize session names, you can use the registration list to [create a training sign-in sheet for each session](/en/tools/signinsheet).

## Which files are supported? Does my workbook get uploaded?

Files stay in your browser. Use an unencrypted `.xlsx` file up to 20 MB, with a maximum of 80 MB when expanded and 500,000 cells across visible worksheets. Each run adds a single-select list to one column with up to 1,000 distinct choices. Multi-select and dependent drop-downs are unsupported. Avoid merged cells in the target range. Protected workbooks or sheets and some complex validation rules can prevent export.

[Back to the Excel Drop-Down List Generator](#tool)
