## How do I download a blank sign-in sheet template?

Choose a blank sheet and a meeting template. Enter the meeting title, date and time, and location, then choose 1–200 blank rows. For a meeting with 30 expected attendees, select 32 rows and 16 rows per page. That gives you two pages with room for two walk-ins.

- **Meeting sign-in sheets** include space for signatures and notes.
- **Training sign-in sheets** have separate sign-in and sign-out columns so trainees can sign at both ends of a session.
- **Event sign-in sheets** include a time column for recording arrivals.

## How do I create sign-in sheets from an Excel roster?

1. Open an `.xlsx` workbook and select the worksheet, or paste cells copied from Excel. Enable the header option if the first nonempty row contains column names. The generator reads displayed values, so check that IDs such as `001` still show their leading zeros in Excel. If your roster uses formulas, recalculate and save the workbook first.
2. Match the columns to name, department, ID and session. Every sheet includes name and department. You can choose whether to print IDs.
3. Group by session to start each session on a fresh page. You can also group by department or keep one list. Both of those options keep the session column when your roster has one.
4. Choose 12, 16 or 20 rows per page. The title repeats on each page. Add up to 20 extra rows at the end of each group for walk-ins. Check the groups and page count before downloading.

If “Morning” and “AM” mean the same session, [add a drop-down list to the Excel session column](/en/tools/exceldropdown) when you collect registrations to keep the labels consistent.

## How do I check for duplicate registrations?

The generator keeps all entries by default. You can exclude repeats when the ID, name, department and session all match. Check entries manually if one ID has different names or departments in the same session, or if two people share a name and have no IDs. Try this sample roster.

| Name | Department | ID | Session |
| --- | --- | --- | --- |
| Alex Lee | Operations | 001 | Morning |
| Alex Lee | Operations | 001 | Morning |
| Alex Lee | Engineering | 002 | Morning |
| Morgan Kim | Engineering | 010 | Morning |
| Alex Lee | Operations | 001 | Afternoon |

The first two entries match exactly. After checking them, you can exclude exact repeats. The other Alex Lee has a different ID, `002`, and the afternoon session needs its own signature from `001`. Removing the one repeat leaves three morning entries and one afternoon entry.

## Should I download Word, Excel or PDF?

Choose **Word (DOCX)** to edit the wording or layout. Use **Excel (XLSX)** to revise the roster, with one worksheet per page. Choose **PDF** for printing on A4 paper. Each download includes all pages in a single file.

If the PDF export reports a missing character, download Word or Excel and select a font that displays the name correctly before printing. After a training session, you can [generate Word certificates in bulk](/en/tools/gendocx) from the confirmed attendance list.

## Is my roster uploaded? Can attendees sign in online?

Your browser processes the roster locally without uploading it. Excel files can be up to 5 MB (40 MB when expanded) with up to 50 columns. The generator supports up to 2,000 attendees and 200 pages after grouping. Attendees sign the printed sheets. This page does not collect or submit electronic attendance records.

[Back to the Sign-in Sheet Generator](#tool)
