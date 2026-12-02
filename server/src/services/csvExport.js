// Turns a report into CSV text that opens in Excel or Google Sheets. One row for each problem.

// Makes one value safe to put in a CSV cell.
function cell(value) {
    let text = value === null || value === undefined ? '' : String(value);

    // A spreadsheet treats a cell that starts with = + - or @ as a formula, and that can be abused (CSV injection).
    // The text comes from scanned pages, so I cannot trust it.
    // A single quote at the start makes it ordinary text.
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;

    // If the text has a comma, a quote or a line break, wrap it in quotes. Quotes inside get doubled.
    if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';

    return text;
}

const HEADER = [
    'Group',
    'Problem',
    'What is wrong',
    'Rule',
    'WCAG criterion',
    'Impact',
    'Places affected',
    'Priority score',
    'Effort to fix',
];

// report is the object that reportService.getReport gives back.
function reportToCsv(report) {
    const rows = [HEADER];

    // Same order as the report page: Fix first, then Fix next, then Fix later.
    for (const band of ['first', 'next', 'later']) {
        const group = report.groups[band];
        for (const item of group.items) {
            rows.push([
                group.label,
                item.title,
                item.whatIsWrong,
                item.ruleId,
                item.wcagCriterion,
                item.impact,
                item.affectedCount,
                item.score,
                item.effort,
            ]);
        }
    }

    // \uFEFF at the start helps Excel read the file as UTF-8 (otherwise accents break). Lines end with \r\n as CSV
    // expects.
    return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

module.exports = { reportToCsv, cell };
