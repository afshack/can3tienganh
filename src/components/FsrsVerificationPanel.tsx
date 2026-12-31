import { useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-react';
import {
  FSRS6_DEFAULT_WEIGHTS,
  initD0,
  initS0,
  nextD,
  nextS_forget,
  nextS_recall,
  retrievability,
} from '../engine/fsrs6';

interface VectorCheckResult {
  id: string;
  title: string;
  formula: string;
  toleranceLabel: string;
  passed: boolean;
  maxError: number;
  rows: Array<{
    label: string;
    expected: string;
    actual: string;
    error: string;
    ok: boolean;
  }>;
}

function runFsrs6VerificationSuite(): VectorCheckResult[] {
  // ---------------- Vector 1: R(10.0, 10.0) == 0.900000 (< 1e-6) ----------------
  const rActual = retrievability(10.0, 10.0, FSRS6_DEFAULT_WEIGHTS);
  const rExpected = 0.9;
  const rErr = Math.abs(rActual - rExpected);
  const v1: VectorCheckResult = {
    id: 'v1',
    title: 'Vector 1 · Công thức Đường cong quên R(t, S)',
    formula: 'R(10.0, 10.0) == 0.900000',
    toleranceLabel: 'Sai số < 1e-6',
    passed: rErr < 1e-6,
    maxError: rErr,
    rows: [
      {
        label: 'R(10.0, 10.0)',
        expected: '0.900000',
        actual: rActual.toFixed(6),
        error: rErr.toExponential(2),
        ok: rErr < 1e-6,
      },
    ],
  };

  // ---------------- Vector 2: 5 consecutive on-time Good (t = S) reviews ----------------
  // Expected S: 2.31 -> 11.91 -> 49.64 -> 173.63 -> 525.69, D: 2.118 -> 2.114 (tol < 0.01)
  const expectedS = [2.31, 11.91, 49.64, 173.63, 525.69];
  const actualS: number[] = [];
  const actualD: number[] = [];

  let s = initS0(3, FSRS6_DEFAULT_WEIGHTS);
  let d = initD0(3, FSRS6_DEFAULT_WEIGHTS);
  actualS.push(s);
  actualD.push(d);

  for (let step = 2; step <= 5; step++) {
    const r = retrievability(s, s, FSRS6_DEFAULT_WEIGHTS);
    d = nextD(d, 3, FSRS6_DEFAULT_WEIGHTS);
    s = nextS_recall(d, s, r, 3, FSRS6_DEFAULT_WEIGHTS);
    actualS.push(s);
    actualD.push(d);
  }

  const v2Rows: VectorCheckResult['rows'] = expectedS.map((exp, idx) => {
    const err = Math.abs(actualS[idx] - exp);
    return {
      label: `Lần ${idx + 1} · S${idx + 1}`,
      expected: exp.toFixed(2),
      actual: actualS[idx].toFixed(2),
      error: err.toFixed(4),
      ok: err < 0.01,
    };
  });

  const dStartErr = Math.abs(actualD[0] - 2.118);
  const dEndErr = Math.abs(actualD[4] - 2.114);
  v2Rows.push(
    {
      label: 'Độ khó đầu D1',
      expected: '2.118',
      actual: actualD[0].toFixed(3),
      error: dStartErr.toFixed(4),
      ok: dStartErr < 0.01,
    },
    {
      label: 'Độ khó sau lần 5 · D5',
      expected: '2.114',
      actual: actualD[4].toFixed(3),
      error: dEndErr.toFixed(4),
      ok: dEndErr < 0.01,
    },
  );

  const v2MaxErr = Math.max(
    ...expectedS.map((exp, idx) => Math.abs(actualS[idx] - exp)),
    dStartErr,
    dEndErr,
  );

  const v2: VectorCheckResult = {
    id: 'v2',
    title: 'Vector 2 · Chuỗi 5 lần Good đúng hạn (t = S)',
    formula: 'S: 2.31 → 11.91 → 49.64 → 173.63 → 525.69 · D: 2.118 → 2.114',
    toleranceLabel: 'Sai số < 0.01',
    passed: v2Rows.every((row) => row.ok),
    maxError: v2MaxErr,
    rows: v2Rows,
  };

  // ---------------- Vector 3: S_forget(D=5, S, R=0.9) ----------------
  // S = 1 / 10 / 100 / 365 -> 0.317 / 1.392 / 3.747 / 5.895 (tol < 0.005)
  const forgetCases: ReadonlyArray<{ sIn: number; expected: number }> = [
    { sIn: 1, expected: 0.317 },
    { sIn: 10, expected: 1.392 },
    { sIn: 100, expected: 3.747 },
    { sIn: 365, expected: 5.895 },
  ];

  const v3Rows: VectorCheckResult['rows'] = forgetCases.map(({ sIn, expected }) => {
    const act = nextS_forget(5, sIn, 0.9, FSRS6_DEFAULT_WEIGHTS);
    const err = Math.abs(act - expected);
    return {
      label: `S_forget(D=5, S=${sIn}, R=0.9)`,
      expected: expected.toFixed(3),
      actual: act.toFixed(3),
      error: err.toFixed(4),
      ok: err < 0.005,
    };
  });

  const v3MaxErr = Math.max(
    ...forgetCases.map(({ sIn, expected }) =>
      Math.abs(nextS_forget(5, sIn, 0.9, FSRS6_DEFAULT_WEIGHTS) - expected),
    ),
  );

  const v3: VectorCheckResult = {
    id: 'v3',
    title: 'Vector 3 · Công thức Suy giảm sau khi quên S_forget',
    formula: 'S_forget(D=5, S ∈ {1, 10, 100, 365}, R=0.9)',
    toleranceLabel: 'Sai số < 0.005',
    passed: v3Rows.every((row) => row.ok),
    maxError: v3MaxErr,
    rows: v3Rows,
  };

  return [v1, v2, v3];
}

interface FsrsVerificationPanelProps {
  onClose: () => void;
}

export function FsrsVerificationPanel({ onClose }: FsrsVerificationPanelProps) {
  const [runCount, setRunCount] = useState(1);

  const results = useMemo(() => {
    void runCount;
    return runFsrs6VerificationSuite();
  }, [runCount]);

  const allPassed = results.every((r) => r.passed);

  return (
    <section
      aria-label="Kiểm Định Thuật Toán FSRS-6"
      className="vintage-parchment-card rounded-2xl p-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#D4BA94] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#9E4F19]" />
            <h2 className="font-vintage text-base font-bold text-[#2C1A0E]">
              Kiểm Định Thuật Toán FSRS-6 (Trực tiếp trên trình duyệt)
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#6E5038]">
            Thực thi trực tiếp 21 trọng số mặc định trong lõi FSRS-6 · Lần chạy #
            <span className="font-mono font-semibold text-[#2C1A0E] tabular-nums">{runCount}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold ${
              allPassed
                ? 'border-[#4F775A] bg-[#DFEBDC] text-[#233E2A]'
                : 'border-[#B84A39] bg-[#F5DFD8] text-[#6B2318]'
            }`}
          >
            {allPassed ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            <span>{allPassed ? 'PASS 3/3 VECTOR' : 'FAIL'}</span>
          </span>

          <button
            type="button"
            onClick={() => setRunCount((c) => c + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Chạy lại</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng kiểm định FSRS-6"
            className="inline-flex items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] p-1.5 text-[#5B402A] transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] hover:text-[#2C1A0E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3 Verification Vector Cards */}
      <div className="mt-5 space-y-4">
        {results.map((vec) => (
          <div
            key={vec.id}
            className={`rounded-xl border p-4 ${
              vec.passed
                ? 'border-[#4F775A]/60 bg-[#DFEBDC]/75'
                : 'border-[#B84A39]/60 bg-[#F5DFD8]/80'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#2C1A0E]">
                  {vec.title}
                </p>
                <p className="mt-0.5 font-mono text-xs text-[#5B402A]">
                  {vec.formula} · {vec.toleranceLabel}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-extrabold ${
                  vec.passed
                    ? 'text-[#233E2A]'
                    : 'text-[#6B2318]'
                }`}
              >
                {vec.passed ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <span>{vec.passed ? 'PASS' : 'FAIL'}</span>
              </span>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#BFA07A] text-[#5B402A]">
                    <th className="py-1.5 pr-3 font-semibold">Mục kiểm tra</th>
                    <th className="py-1.5 pr-3 text-right font-semibold">Chuẩn</th>
                    <th className="py-1.5 pr-3 text-right font-semibold">Thực tế</th>
                    <th className="py-1.5 pr-3 text-right font-semibold">Sai số</th>
                    <th className="py-1.5 text-right font-semibold">Kết quả</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C9AA7F]/60">
                  {vec.rows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-1.5 pr-3 text-[#2C1A0E]">
                        {row.label}
                      </td>
                      <td className="py-1.5 pr-3 text-right text-[#5B402A]">
                        {row.expected}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-bold text-[#2C1A0E]">
                        {row.actual}
                      </td>
                      <td className="py-1.5 pr-3 text-right text-[#6E5038]">
                        {row.error}
                      </td>
                      <td
                        className={`py-1.5 text-right font-bold ${
                          row.ok
                            ? 'text-[#233E2A]'
                            : 'text-[#6B2318]'
                        }`}
                      >
                        {row.ok ? 'PASS' : 'FAIL'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
