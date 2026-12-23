import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import type { Exam, ExamResult, Question, QuestionPaper, Student } from '../types';

export function exportToCsv<T extends object>(filename: string, rows: T[]) {
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(
  filename: string,
  sheets: Array<{ name: string; rows: Record<string, unknown>[] }>,
) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.json_to_sheet(sheet.rows.length > 0 ? sheet.rows : [{}]);
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function downloadQuestionPaperPdf(paper: QuestionPaper) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('DATA ALCOTT SYSTEMS — EXAMINATION CELL', pageWidth / 2, 30, { align: 'center' });
  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(paper.title, pageWidth / 2, 50, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(
    `${paper.subjectCode} · ${paper.subjectName} · Duration: ${paper.durationMinutes} min · Max Marks: ${paper.actualMarks}`,
    pageWidth / 2,
    68,
    { align: 'center' },
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Instructions:', 40, 108);
  doc.setFont('helvetica', 'normal');
  const wrappedInst = doc.splitTextToSize(paper.instructions || 'Answer all questions.', pageWidth - 80);
  doc.text(wrappedInst, 40, 122);

  let y = 122 + wrappedInst.length * 14 + 10;
  doc.setDrawColor(203, 213, 225);
  doc.line(40, y, pageWidth - 40, y);
  y += 22;

  paper.questions.forEach((q: Question, idx: number) => {
    if (y > 740) {
      doc.addPage();
      y = 50;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const meta = `[${q.marks} ${q.marks === 1 ? 'mark' : 'marks'} · ${q.difficulty} · ${q.bloomsLevel}]`;
    doc.text(`Q${idx + 1}.`, 40, y);
    doc.setFont('helvetica', 'normal');
    const qLines = doc.splitTextToSize(q.text, pageWidth - 135);
    doc.text(qLines, 65, y);

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(meta, pageWidth - 40, y, { align: 'right' });
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    y += Math.max(14, qLines.length * 13 + 4);

    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, oIdx) => {
        if (y > 760) {
          doc.addPage();
          y = 50;
        }
        const label = String.fromCharCode(65 + oIdx);
        doc.text(`${label}) ${opt}`, 76, y);
        y += 13;
      });
    }
    y += 10;
  });

  doc.save(`${paper.subjectCode}_${paper.id}_QuestionPaper.pdf`);
}

export function downloadMarksheetPdf(student: Student, results: ExamResult[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('STATEMENT OF MARKS', pageWidth / 2, 34, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Data Alcott Systems · Academic Examination Board', pageWidth / 2, 54, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Student Name: ${student.fullName}`, 40, 108);
  doc.text(`Student ID: ${student.id}`, pageWidth - 40, 108, { align: 'right' });
  doc.text(`Department: ${student.department}`, 40, 126);
  doc.text(`Semester ${student.semester} · Section ${student.section}`, pageWidth - 40, 126, { align: 'right' });
  doc.text(`Email: ${student.email}`, 40, 144);
  doc.text(`Issued: ${new Date().toLocaleDateString()}`, pageWidth - 40, 144, { align: 'right' });

  const totalObt = results.reduce((s, r) => s + r.marksObtained, 0);
  const totalMax = results.reduce((s, r) => s + r.maxMarks, 0);
  const overallPct = totalMax > 0 ? Math.round((totalObt / totalMax) * 1000) / 10 : 0;

  autoTable(doc, {
    startY: 168,
    head: [['Code', 'Examination / Subject', 'Marks', 'Percentage', 'Grade', 'Status']],
    body: results.map((r) => [
      r.subjectCode,
      r.subjectName,
      `${r.marksObtained} / ${r.maxMarks}`,
      `${r.percentage.toFixed(1)}%`,
      r.grade,
      r.status,
    ]),
    styles: { fontSize: 9.5, cellPadding: 8 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 280) + 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total Marks: ${totalObt} / ${totalMax}`, 40, finalY);
  doc.text(`Overall Percentage: ${overallPct.toFixed(1)}%`, pageWidth / 2, finalY, { align: 'center' });
  doc.text(`Result: ${overallPct >= 50 ? 'PASS' : 'FAIL'}`, pageWidth - 40, finalY, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Grading Scale: A+ (90–100), A (80–89), B+ (70–79), B (60–69), C (50–59), F (<50). Pass mark: 50%.', 40, finalY + 28);
  doc.text('Controller of Examinations', pageWidth - 40, finalY + 68, { align: 'right' });
  doc.line(pageWidth - 180, finalY + 54, pageWidth - 40, finalY + 54);

  doc.save(`${student.id}_Marksheet.pdf`);
}

export function downloadHallTicketPdf(student: Student, exams: Exam[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('EXAMINATION HALL TICKET', pageWidth / 2, 34, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Data Alcott Systems · Official Admit Card', pageWidth / 2, 54, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.rect(40, 100, pageWidth - 80, 92);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text(student.fullName, 56, 126);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Student ID: ${student.id}`, 56, 146);
  doc.text(`Department: ${student.department}`, 56, 162);
  doc.text(`Semester ${student.semester} · Section ${student.section}`, 56, 178);

  doc.text(`Seat Number: ${student.seatNumber || 'TBD'}`, pageWidth - 56, 126, { align: 'right' });
  doc.text(`Email: ${student.email}`, pageWidth - 56, 146, { align: 'right' });
  doc.text(`Phone: ${student.phone}`, pageWidth - 56, 162, { align: 'right' });

  autoTable(doc, {
    startY: 214,
    head: [['Date', 'Time', 'Code', 'Examination Title', 'Room']],
    body: exams.map((e) => [
      e.date,
      `${e.startTime}–${e.endTime}`,
      e.subjectCode,
      e.title,
      e.room,
    ]),
    styles: { fontSize: 9, cellPadding: 8 },
    headStyles: { fillColor: [109, 40, 217], textColor: 255 },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 340) + 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Candidate Instructions', 40, finalY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const rules = [
    '1. Report to the assigned examination hall at least 20 minutes before start time.',
    '2. Carry a valid institutional identity card along with this hall ticket.',
    '3. Electronic gadgets, smartwatches, and unauthorized notes are strictly prohibited.',
    '4. Occupy only the seat number indicated on this admit card.',
  ];
  rules.forEach((line, i) => doc.text(line, 40, finalY + 18 + i * 14));

  doc.line(40, finalY + 110, 170, finalY + 110);
  doc.text('Candidate Signature', 40, finalY + 124);
  doc.line(pageWidth - 190, finalY + 110, pageWidth - 40, finalY + 110);
  doc.text('Controller of Examinations', pageWidth - 40, finalY + 124, { align: 'right' });

  doc.save(`${student.id}_HallTicket.pdf`);
}

export function downloadSummaryReportPdf(
  title: string,
  stats: Array<{ label: string; value: string }>,
  results: ExamResult[],
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, 40, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Generated on ${new Date().toLocaleString()} · Data Alcott Systems`, 40, 50);

  doc.setTextColor(15, 23, 42);
  let sx = 40;
  let sy = 96;
  stats.forEach((st, idx) => {
    doc.setDrawColor(226, 232, 240);
    doc.rect(sx, sy, 122, 46);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(st.label, sx + 10, sy + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(st.value, sx + 10, sy + 36);
    doc.setFont('helvetica', 'normal');
    sx += 130;
    if ((idx + 1) % 4 === 0) {
      sx = 40;
      sy += 56;
    }
  });

  autoTable(doc, {
    startY: sy + 72,
    head: [['Student', 'ID', 'Subject', 'Score', 'Pct', 'Grade', 'Status']],
    body: results.slice(0, 60).map((r) => [
      r.studentName,
      r.studentId,
      r.subjectCode,
      `${r.marksObtained}/${r.maxMarks}`,
      `${r.percentage.toFixed(1)}%`,
      r.grade,
      r.status,
    ]),
    styles: { fontSize: 8.5, cellPadding: 6 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
  });

  doc.save(`Examination_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}
