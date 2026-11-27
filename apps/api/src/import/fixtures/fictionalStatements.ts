import { PDFDocument, StandardFonts } from 'pdf-lib';

/**
 * Every name, number, merchant and amount below is invented. The layout mirrors
 * the structure the user pasted; no real statement data is used anywhere.
 */
export type FixtureKind =
  | 'basic'
  | 'page-break'
  | 'bad-decimal'
  | 'duplicate-same-day'
  | 'zero-and-missing-date'
  | 'unrecognized';

const HEADER = (page: number, total: number): string[] => [
  'REKENING TAHAPAN LINTAS BERBINTANG',
  'KCP TANJUNG SARI MELATI',
  'DEWI KUSUMA WARDANI',
  'NO. REKENING : 4471209981',
  'KOTA BANDUNG',
  'HALAMAN :',
  `${page} / ${total}`,
  'JL. MELATI RAYA NO. 12 JAWA BARAT',
  'PERIODE : MARET 2026',
  'BANDUNG 40231',
  'MATA UANG : IDR',
  'INDONESIA',
  'CATATAN:',
  '- LINTAS berhak melakukan koreksi apabila ada kesalahan.',
  'TANGGAL KETERANGAN CBG MUTASI SALDO',
];

const ROWS: string[] = [
  '01/03 TRSF E-BANKING DB',
  '2203/FTFVA/LM4471',
  '75,000.00 DB 2,375,000.00',
  'TANGGAL :28/02',
  '88120/DANA',
  '021300445566',
  '02/03 DB INTERCHANGE',
  'DompetKu ID',
  '27,500.00 DB',
  'TANGGAL :01/03',
  '6612009988774455/Y',
  '02/03 TRANSAKSI DEBIT TGL: 02/03',
  '42,000.00 DB 2,305,500.00',
  'QR 118',
  '00000.00Kedai Kopi Awan',
  '03/03 BIAYA ADM 0998 12,000.00 DB',
  '03/03 TRANSAKSI DEBIT TGL: 03/03',
  '89,000.00 DB 2,204,500.00',
  'QR 220',
  '00000.00Toko Buku Lintas',
  '05/03 TRSF E-BANKING CR 0503/FTSCY/LM2210',
  '150,000.00 2,354,500.00',
  '150000.00',
  'RIZKY MAULANA',
];

// Label style mirrors the observed last-page summary block; all values invented.
const SUMMARY = (opening: string, closing: string, debit: string, credit: string): string[] => [
  `SALDO AWAL : ${opening}`,
  `MUTASI CR : ${credit} 10`,
  `MUTASI DB : ${debit} 63`,
  `SALDO AKHIR : ${closing}`,
];

async function buildPdf(pages: string[][]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([612, 792]);
    let y = 765;
    for (const line of lines) {
      page.drawText(line, { x: 34, y, size: 8, font });
      y -= 11;
    }
  }
  return Buffer.from(await doc.save());
}

export async function buildFictionalStatement(kind: FixtureKind): Promise<Buffer> {
  if (kind === 'basic') {
    return buildPdf([
      [
        ...HEADER(1, 1),
        '01/03 SALDO AWAL 2,450,000.00',
        ...ROWS,
        ...SUMMARY('2,450,000.00', '2,354,500.00', '245,500.00', '150,000.00'),
      ],
    ]);
  }

  if (kind === 'page-break') {
    const splitStart = ['06/03 TRANSAKSI DEBIT TGL: 06/03', 'QR 331'];
    const splitEnd = [
      '00000.00Warung Nasi Mawar',
      '18,000.00 DB 2,336,500.00',
      '07/03 DB INTERCHANGE',
      'SakuBersama ID',
      '9,500.00 DB',
      'TANGGAL :06/03',
      '3322110099887766/Y',
      '07/03 TRANSAKSI DEBIT TGL: 07/03',
      '23,000.00 DB 2,304,000.00',
      'QR 402',
      '00000.00Apotek Sehat Selalu',
      'SALDO AWAL : 2,450,000.00',
      'MUTASI CR : 150,000.00 10',
      'MUTASI DB : 296,000.00 63',
      'SALDO AKHIR : 2,304,000.00',
    ];
    return buildPdf([
      [
        ...HEADER(1, 2),
        '01/03 SALDO AWAL 2,450,000.00',
        ...ROWS,
        ...splitStart,
        'Bersambung ke halaman berikut',
      ],
      [...HEADER(2, 2), ...splitEnd],
    ]);
  }

  if (kind === 'duplicate-same-day') {
    return buildPdf([
      [
        ...HEADER(1, 1),
        '01/03 SALDO AWAL 1,000,000.00',
        '02/03 TRANSAKSI DEBIT TGL: 02/03',
        '25,000.00 DB 975,000.00',
        'QR 101',
        '00000.00Kedai Kopi Awan',
        '02/03 TRANSAKSI DEBIT TGL: 02/03',
        '25,000.00 DB 950,000.00',
        'QR 101',
        '00000.00Kedai Kopi Awan',
        '03/03 BIAYA ADM 0998 10,000.00 DB',
        ...SUMMARY('1,000,000.00', '940,000.00', '60,000.00', '0.00'),
      ],
    ]);
  }

  if (kind === 'zero-and-missing-date') {
    return buildPdf([
      [
        'REKENING TAHAPAN LINTAS BERBINTANG',
        'TANGGAL KETERANGAN CBG MUTASI SALDO',
        '01/03 SALDO AWAL 500,000.00',
        '02/03 BIAYA ADM NOL 0.00 DB',
        '03/03 TRANSAKSI TANPA PERIODE 25,000.00 DB',
        ...SUMMARY('500,000.00', '475,000.00', '25,000.00', '0.00'),
      ],
    ]);
  }

  if (kind === 'unrecognized') {
    return buildPdf([['DOKUMEN LAIN', 'Ini bukan e-Statement BCA.']]);
  }

  // A deliberately non-integer amount + a wrong closing balance, to exercise warnings.
  return buildPdf([
    [
      ...HEADER(1, 1),
      '01/03 SALDO AWAL 2,450,000.00',
      ...ROWS,
      '04/03 BIAYA LAIN 12,500.75 DB',
      ...SUMMARY('2,450,000.00', '2,354,500.75', '258,000.75', '150,000.00'),
    ],
  ]);
}
