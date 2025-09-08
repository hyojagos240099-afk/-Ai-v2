import React, { useMemo, useState } from "react";

// 단일 파일 React 컴포넌트 (외부 백엔드/라이브러리 없이 동작)
// - 언어: JavaScript / Python 선택
// - 간이 정적 점검(린트) + 요약 리뷰 생성
// - 결과 저장(텍스트 파일 다운로드)
// 미리보기에서 곧바로 사용할 수 있도록 디펜던시 없이 작성했습니다.

// --- 간단 규칙 기반 체크 ---
const simpleChecks = {
  javascript: [
    {
      id: "no-eval",
      label: "eval 사용",
      test: (src) => /\beval\s*\(/.test(src),
      level: "높음",
      tip: "eval은 보안/성능 위험이 큽니다. 안전한 파서나 명시적 로직으로 대체하세요.",
    },
    {
      id: "no-console",
      label: "불필요한 console",
      test: (src) => /\bconsole\./.test(src),
      level: "낮음",
      tip: "프로덕션 단계에서는 로거 라이브러리를 사용하거나 제거하세요.",
    },
    {
      id: "var-prefer-let-const",
      label: "var 사용",
      test: (src) => /\bvar\s+/.test(src),
      level: "중간",
      tip: "블록 스코프 보장을 위해 let/const를 사용하세요.",
    },
    {
      id: "todo-leftover",
      label: "TODO/FIXME 남음",
      test: (src) => /(TODO|FIXME)/.test(src),
      level: "낮음",
      tip: "제출 전 TODO/FIXME를 처리하거나 이슈로 분리하세요.",
    },
  ],
  python: [
    {
      id: "bare-except",
      label: "너무 넓은 except",
      test: (src) => /except\s*:\s*\n/.test(src),
      level: "중간",
      tip: "except Exception 또는 구체 예외로 한정하고 로깅/처리를 분리하세요.",
    },
    {
      id: "print-leftover",
      label: "불필요한 print",
      test: (src) => /\bprint\s*\(/.test(src),
      level: "낮음",
      tip: "디버그 출력은 logging 모듈로 전환하거나 제거하세요.",
    },
    {
      id: "input-usage",
      label: "input 사용",
      test: (src) => /\binput\s*\(/.test(src),
      level: "정보",
      tip: "입력 검증, 타임아웃, 예외 처리를 고려하세요.",
    },
    {
      id: "global-usage",
      label: "global 사용",
      test: (src) => /\bglobal\s+\w+/.test(src),
      level: "낮음",
      tip: "전역 상태 의존을 줄이고 함수 인자로 주입하세요.",
    },
  ],
};

function runSimpleLint(language, src) {
  const rules = simpleChecks[language] || [];
  return rules
    .map((r) => ({ id: r.id, label: r.label, level: r.level, hit: r.test(src), tip: r.tip }))
    .filter((x) => x.hit);
}

function analyzeHeuristics(language, src) {
  const lines = src.split(/\n/);
  const lineCount = lines.length;
  const blankLines = lines.filter((l) => /^\s*$/.test(l)).length;
  const commentLines = lines.filter((l) =>
    language === "python" ? /^\s*#/.test(l) : /^\s*\/\//.test(l)
  ).length;
  const functionCount = (src.match(language === "python" ? /\bdef\s+\w+\s*\(/g : /\bfunction\b|\b\w+\s*=\s*\(/g) || []).length;
  const loopCount = (src.match(/\bfor\b|\bwhile\b/g) || []).length;
  const ifCount = (src.match(/\bif\b/g) || []).length;

  // 아주 간단한 복잡도 점수 (참고용)
  const complexity = ifCount + loopCount + functionCount;

  return { lineCount, blankLines, commentLines, functionCount, loopCount, ifCount, complexity };
}

function buildReview(language, src, issues, stats, guidelines) {
  const header = `언어: ${language.toUpperCase()}\n총 줄 수: ${stats.lineCount}\n함수 수: ${stats.functionCount}\n조건/반복문 수: ${stats.ifCount + stats.loopCount} (if: ${stats.ifCount}, loop: ${stats.loopCount})\n주석 라인: ${stats.commentLines}`;

  const issueText = issues.length
    ? issues.map((it, i) => `${i + 1}. [${it.level}] ${it.label} - ${it.tip}`).join("\n")
    : "발견된 핵심 경고 없음(간이 규칙 기준). 상세 점검은 전문 린터/테스트를 병행하세요.";

  const baseAdvice = [
    "함수는 단일 책임으로 분리하고, 30~40줄 내외로 유지해 가독성을 높이세요.",
    "조건 분기와 반복문이 많다면 조기 리턴, 헬퍼 함수 도입으로 복잡도를 낮추세요.",
    language === "python"
      ? "타입 힌트와 docstring을 추가해 협업/유지보수를 개선하세요. (mypy, pydocstyle 추천)"
      : "TypeScript 또는 JSDoc 주석으로 타입 안전성을 높이세요.",
    "테스트(단위/통합)를 추가해 리팩토링 시 회귀를 방지하세요.",
  ].filter(Boolean);

  const guidelinePart = guidelines?.trim()
    ? `\n\n요구/가이드라인 고려:\n- ${guidelines.trim().split(/\n|\r/).filter(Boolean).join("\n- ")}`
    : "";

  return (
    `# 코드 요약 분석\n${header}\n\n# 간이 규칙 경고\n${issueText}\n\n# 개선 제안\n- ${baseAdvice.join("\n- ")}` + guidelinePart
  );
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const JS_SAMPLE = `// 예시: 배열 합계
function sum(arr) {
  var total = 0; // TODO: let으로 바꾸기
  for (let i = 0; i < arr.length; i++) {
    total += arr[i];
  }
  console.log('sum:', total); // 제출 전 제거
  return total;
}`;

const PY_SAMPLE = `# 예시: 평균 계산기

def avg(nums):
    total = 0
    try:
        for n in nums:
            total += n
    except:
        print('오류')  # logging 권장
        return 0
    return total / len(nums) if nums else 0
`;

export default function CodeReviewApp() {
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState(PY_SAMPLE);
  const [guidelines, setGuidelines] = useState("성능과 가독성을 우선하고, 콘솔/print는 제출 전 제거");
  const [issues, setIssues] = useState([]);
  const [review, setReview] = useState("");
  const stats = useMemo(() => analyzeHeuristics(language, code), [language, code]);

  const runChecks = () => {
    const res = runSimpleLint(language, code);
    setIssues(res);
  };

  const makeReview = () => {
    const res = runSimpleLint(language, code);
    const text = buildReview(language, code, res, stats, guidelines);
    setIssues(res);
    setReview(text);
  };

  const loadSample = (lang) => {
    setLanguage(lang);
    setCode(lang === "python" ? PY_SAMPLE : JS_SAMPLE);
    setReview("");
    setIssues([]);
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">AI 코드 리뷰 프로토타입 (프론트엔드 전용)</h1>
          <div className="flex gap-2">
            <button className="px-3 py-2 rounded-lg bg-white border hover:bg-gray-100" onClick={() => loadSample("python")}>Python 예시</button>
            <button className="px-3 py-2 rounded-lg bg-white border hover:bg-gray-100" onClick={() => loadSample("javascript")}>JS 예시</button>
          </div>
        </header>

        <section className="grid md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <label className="block text-sm font-medium">언어 선택</label>
            <select
              className="w-full rounded-lg border bg-white p-2"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
            </select>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-medium">검토 가이드라인(선택)</label>
            <input
              className="w-full rounded-lg border bg-white p-2"
              value={guidelines}
              onChange={(e) => setGuidelines(e.target.value)}
              placeholder="예: 보안 우선, 콘솔 출력 금지, 함수 30줄 이하 등"
            />
          </div>
        </section>

        <section className="grid md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium">코드 입력</label>
            <textarea
              className="w-full min-h-[320px] rounded-lg border bg-white p-3 font-mono text-sm"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
            />
            <div className="flex gap-2">
              <button className="px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700" onClick={runChecks}>간이 점검</button>
              <button className="px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700" onClick={makeReview}>리뷰 생성</button>
              {review && (
                <button
                  className="px-3 py-2 rounded-lg bg-gray-800 text-white hover:bg-gray-900"
                  onClick={() => downloadText(`review_${language}.txt`, review)}
                >결과 저장</button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border bg-white p-3">
              <h3 className="font-semibold mb-2">요약 통계</h3>
              <ul className="text-sm leading-7">
                <li>총 줄 수: <b>{stats.lineCount}</b> / 주석 라인: <b>{stats.commentLines}</b> / 공백 라인: <b>{stats.blankLines}</b></li>
                <li>함수 수: <b>{stats.functionCount}</b></li>
                <li>조건문 if: <b>{stats.ifCount}</b> / 반복문: <b>{stats.loopCount}</b></li>
                <li>간이 복잡도 점수: <b>{stats.complexity}</b> (참고용)</li>
              </ul>
            </div>

            <div className="rounded-lg border bg-white p-3">
              <h3 className="font-semibold mb-2">간이 규칙 경고</h3>
              {issues.length === 0 ? (
                <p className="text-sm text-gray-600">아직 점검 전이거나 경고 없음.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {issues.map((it) => (
                    <li key={it.id} className="p-2 rounded border">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">[{it.level}] {it.label}</span>
                      </div>
                      <div className="text-gray-700 mt-1">{it.tip}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border bg-white p-3">
          <h3 className="font-semibold mb-2">리뷰 결과</h3>
          {review ? (
            <pre className="whitespace-pre-wrap text-sm font-mono">{review}</pre>
          ) : (
            <p className="text-sm text-gray-600">“리뷰 생성”을 누르면 요약 분석과 개선 제안이 여기에 표시돼요.</p>
          )}
        </section>

        <footer className="text-xs text-gray-500">
          ※ 이 데모는 교육용이며, 실제 품질 점검에는 ESLint/Flake8/mypy, 테스트, 정적 분석, 보안 스캐너 등과 병행하세요.
        </footer>
      </div>
    </div>
  );
}
