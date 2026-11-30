const ExcelJS = require('exceljs');

const fmtIST = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  });

// Builds a real .xlsx workbook from registration documents
async function buildWorkbook(items, companyName) {
  const wb = new ExcelJS.Workbook();
  wb.creator = companyName || 'Gerpix Digital Studio';
  wb.created = new Date();

  const ws = wb.addWorksheet('Registrations', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'S.No', key: 'sno', width: 7 },
    { header: 'Reg ID', key: 'regId', width: 15 },
    { header: 'Name', key: 'fullName', width: 24 },
    { header: 'Email', key: 'email', width: 30 },
    { header: 'Mobile', key: 'phone', width: 14 },
    { header: 'College', key: 'college', width: 32 },
    { header: 'Department', key: 'department', width: 20 },
    { header: 'Year', key: 'year', width: 12 },
    { header: 'Track', key: 'domain', width: 22 },
    { header: 'Duration', key: 'duration', width: 12 },
    { header: 'Skills', key: 'skills', width: 30 },
    { header: 'Why join', key: 'motivation', width: 40 },
    { header: 'Portfolio / Resume', key: 'resumeLink', width: 32 },
    { header: 'Status', key: 'status', width: 13 },
    { header: 'Registered on', key: 'createdAt', width: 22 }
  ];

  items.forEach((r, i) => {
    ws.addRow({
      sno: i + 1,
      regId: r.regId,
      fullName: r.fullName,
      email: r.email,
      phone: String(r.phone), // keep as text
      college: r.college,
      department: r.department,
      year: r.year,
      domain: r.domain,
      duration: r.duration,
      skills: r.skills || '',
      motivation: r.motivation || '',
      resumeLink: r.resumeLink || '',
      status: r.status,
      createdAt: fmtIST(r.createdAt)
    });
  });

  const header = ws.getRow(1);
  header.height = 22;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FF1A1100' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF9F1A' } };
    cell.alignment = { vertical: 'middle' };
  });
  ws.eachRow((row, n) => {
    if (n > 1) row.alignment = { vertical: 'top', wrapText: true };
  });
  ws.autoFilter = { from: 'A1', to: { row: 1, column: ws.columns.length } };

  return wb;
}

module.exports = { buildWorkbook };
