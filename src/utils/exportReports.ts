import type { SpeakingQuestion } from '../data/questions';
import type { QuestionResult, SavedSessionRecord } from '../types';
import { formatDuration } from './speech';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

/**
 * Generates a formatted Vietnamese Grade 4 Speaking Test report in .docx format
 * ready for printing or sending to parents. Lazily loads `docx` on demand.
 */
export async function exportStudentReportDocx(params: {
  studentName: string;
  className: string;
  questions: SpeakingQuestion[];
  results: Record<number, QuestionResult>;
  totalSeconds: number;
  aiSummary?: string;
}): Promise<void> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const { studentName, className, questions, results, totalSeconds, aiSummary } = params;
  const displayName = studentName.trim() || 'Học sinh lớp 4';
  const correctCount = questions.filter((q) => results[q.id]?.grade === 'correct').length;
  const gradedCount = questions.filter(
    (q) => results[q.id]?.grade === 'correct' || results[q.id]?.grade === 'incorrect'
  ).length;
  const score10 =
    questions.length > 0 ? ((correctCount / questions.length) * 10).toFixed(1) : '0.0';
  const todayStr = new Date().toLocaleDateString('vi-VN');

  const cellBorders = {
    top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
  };

  const makeHeaderCell = (text: string, widthPct: number) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: { fill: '1D4ED8', type: ShadingType.CLEAR },
      borders: cellBorders,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text, bold: true, color: 'FFFFFF', size: 20 })],
        }),
      ],
    });

  const makeBodyCell = (text: string, options?: { bold?: boolean; color?: string; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }) =>
    new TableCell({
      borders: cellBorders,
      children: [
        new Paragraph({
          alignment: options?.align ?? AlignmentType.LEFT,
          children: [
            new TextRun({
              text,
              bold: options?.bold,
              color: options?.color ?? '1E293B',
              size: 19,
            }),
          ],
        }),
      ],
    });

  const questionRows = questions.map((q, idx) => {
    const res = results[q.id];
    const gradeText =
      res?.grade === 'correct'
        ? 'Đạt'
        : res?.grade === 'incorrect'
          ? 'Chưa đạt'
          : 'Chưa chấm';
    const gradeColor =
      res?.grade === 'correct'
        ? '15803D'
        : res?.grade === 'incorrect'
          ? 'BE123C'
          : '64748B';
    const feedback =
      res?.aiEval?.encouragement || res?.feedback || (res?.grade === 'correct' ? 'Tốt' : '');

    return new TableRow({
      children: [
        makeBodyCell(`${idx + 1}`, { align: AlignmentType.CENTER, bold: true }),
        makeBodyCell(`${q.unit}\n${q.question}`),
        makeBodyCell(res?.studentAnswer || '(Chưa ghi nhận chữ)'),
        makeBodyCell(q.modelAnswer),
        makeBodyCell(gradeText, { align: AlignmentType.CENTER, bold: true, color: gradeColor }),
        makeBodyCell(feedback),
      ],
    });
  });

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_1,
      children: [
        new TextRun({
          text: 'PHIẾU KẾT QUẢ KIỂM TRA NÓI TIẾNG ANH LỚP 4',
          bold: true,
          color: '1E3A8A',
          size: 30,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Chương trình Global Success · Học kỳ 1 · Ngày kiểm tra: ${todayStr}`,
          italics: true,
          color: '475569',
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({ text: 'Họ và tên học sinh: ', bold: true, size: 22 }),
        new TextRun({ text: displayName, size: 22 }),
        new TextRun({ text: '     |     Lớp: ', bold: true, size: 22 }),
        new TextRun({ text: className || '4', size: 22 }),
      ],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new TextRun({ text: 'Kết quả: ', bold: true, size: 22 }),
        new TextRun({
          text: `${correctCount}/${questions.length} câu đạt (Quy đổi: ${score10}/10 điểm)`,
          bold: true,
          color: '15803D',
          size: 22,
        }),
        new TextRun({
          text: `   |   Đã chấm: ${gradedCount}/${questions.length}   |   Thời gian: ${formatDuration(totalSeconds)}`,
          size: 20,
          color: '475569',
        }),
      ],
    }),
  ];

  if (aiSummary && aiSummary.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({
            text: 'NHẬN XÉT TỔNG QUÁT CỦA GIÁO VIÊN / TRỢ LÝ AI:',
            bold: true,
            color: '1D4ED8',
            size: 22,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 220 },
        children: [new TextRun({ text: aiSummary.trim(), size: 21, color: '1E293B' })],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { before: 80, after: 100 },
      children: [
        new TextRun({
          text: 'BẢNG CHI TIẾT CÁC CÂU HỎI NÓI:',
          bold: true,
          color: '1E3A8A',
          size: 22,
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            makeHeaderCell('STT', 6),
            makeHeaderCell('Câu hỏi & Unit', 22),
            makeHeaderCell('Học sinh trả lời', 20),
            makeHeaderCell('Đáp án mẫu', 20),
            makeHeaderCell('Kết quả', 10),
            makeHeaderCell('Nhận xét / Gợi ý', 22),
          ],
        }),
        ...questionRows,
      ],
    }),
    new Paragraph({
      spacing: { before: 360 },
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({
          text: 'Giáo viên đánh giá (Ký và ghi rõ họ tên): ............................................',
          italics: true,
          size: 20,
          color: '334155',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = sanitizeFilename(`${displayName}_${className || 'Lop4'}`);
  triggerBlobDownload(blob, `Phieu_Diem_Noi_${safeName || 'HocSinh'}.docx`);
}

function escapeCsv(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Exports class test history as UTF-8 BOM CSV for direct opening in Microsoft Excel.
 */
export function exportHistoryCsv(history: SavedSessionRecord[]): void {
  const headers = [
    'STT',
    'Họ và tên',
    'Lớp',
    'Chế độ thi',
    'Hình thức',
    'Số câu đạt',
    'Tổng số câu',
    'Điểm thang 10',
    'Số sao',
    'Thời gian làm bài',
    'Thời điểm hoàn thành',
  ];

  const rows = history.map((rec, idx) => {
    const score10 =
      rec.totalQuestions > 0 ? ((rec.score / rec.totalQuestions) * 10).toFixed(1) : '0.0';
    return [
      idx + 1,
      rec.studentName,
      rec.className,
      rec.modeLabel,
      rec.sessionStyle === 'exam' ? 'Thi thật' : 'Luyện tập',
      rec.score,
      rec.totalQuestions,
      score10,
      rec.starsEarned ?? 0,
      formatDuration(rec.totalSeconds),
      rec.completedAt,
    ]
      .map(escapeCsv)
      .join(',');
  });

  // UTF-8 BOM ensures Excel renders Vietnamese diacritics properly
  const csvContent = `\uFEFF${headers.map(escapeCsv).join(',')}\r\n${rows.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `Bang_Diem_Speaking_Test_4_${dateTag}.csv`);
}
