import React, { useState, useEffect } from "react";
import { metrics, projects, fmt } from "./model";
import { request } from "./client";
import { City, Stats } from "./ui";
import { ArrowRight, Check, Plus, Minus, Landmark } from "lucide-react";
function Chart({ id, history }) {
  const [sample, show] = useState(15);
  let { name, unit, color } = metrics[id];
  const series = history.map((row) => row[id]);
  const low = Math.min(...series),
    high = Math.max(...series);
  const y = (v) => (high === low ? 95 : 170 - ((v - low) * 145) / (high - low));
  const points = series.map((v, j) => j * 40 + "," + y(v)).join(" ");
  return (
    <section className="panel chart">
      <h2>{name}</h2>
      <p aria-live="polite">
        {sample === 15
          ? "Сегодня"
          : sample === 14
            ? "Вчера"
            : 15 - sample + " дн. назад"}{" "}
        ·{" "}
        <b>
          {fmt(series[sample])}
          {unit}
        </b>
      </p>
      <div className="between">
        <small>
          Мин. {fmt(low)}
          {unit}
        </small>
        <small>
          Макс. {fmt(high)}
          {unit}
        </small>
      </div>
      <svg viewBox="-10 0 620 195" role="img" aria-label={name + " за 16 дней"}>
        {[25, 73, 121, 170].map((h) => (
          <path
            key={h}
            d={"M0 " + h + "H600"}
            stroke="#d9e2ee"
            strokeDasharray="5 5"
          />
        ))}
        <polygon
          points={"0,180 " + points + " 600,180"}
          fill={color}
          opacity=".08"
        />
        <polyline points={points} stroke={color} fill="none" strokeWidth="3" />
        {series.map((v, j) => (
          <g key={j}>
            <circle
              cx={j * 40}
              cy={y(v)}
              r={sample === j ? 7 : 4}
              fill={color}
              stroke="white"
              strokeWidth="2"
            />
            <rect
              x={j * 40 - 20}
              width="40"
              height="190"
              fill="transparent"
              onPointerMove={() => show(j)}
              onClick={() => show(j)}
            />
          </g>
        ))}
      </svg>
      <input
        aria-label="День графика"
        type="range"
        value={sample}
        min="0"
        max="15"
        onChange={(e) => show(+e.target.value)}
      />
      <div className="between">
        <small>15 дней назад</small>
        <small>Сегодня</small>
      </div>
    </section>
  );
}
function Picker({ select, id, numbers }) {
  return (
    <div className="picker">
      {metrics.map(({ name, unit, color, Icon }, i) => (
        <button key={i} aria-pressed={id === i} onClick={() => select(i)}>
          <Icon size={20} color={color} />
          {name}
          <b>
            {fmt(numbers[i])}
            {unit}
          </b>
        </button>
      ))}
    </div>
  );
}
function Council({
  chosen,
  change,
  id,
  select,
  numbers,
  version,
  busy,
  llmEnabled,
}) {
  const applied = chosen.includes(id);
  const [result, store] = useState(null),
    [attempt, retry] = useState(0),
    [error, warn] = useState(""),
    [thinking, wait] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    store(null);
    warn("");
    request("council", { version, id, days: 30 }, controller.signal)
      .then(store)
      .catch((e) => {
        if (!controller.signal.aborted) warn(e.message);
      });
    return () => controller.abort();
  }, [version, id, attempt]);
  const analysis =
    result?.id === id && result.version === version ? result : null;
  const future = analysis?.now.scenario;
  async function explain() {
    wait(true);
    try {
      store(await request("council", { version, id, days: 30, llm: true }));
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h1>AI-совет</h1>
      <p>
        Сравните проекты и выберите, что изменить в городе. Пять экспертов
        сравнивают два сценария на 30 дней.
      </p>
      <div className="grid council">
        <div className="picker">
          {projects.map(([label], i) => {
            let Icon = metrics[i].Icon;
            return (
              <button
                disabled={thinking || busy}
                key={i}
                aria-pressed={i === id}
                onClick={() => select(i)}
              >
                <Icon color={metrics[i].color} />
                {label}
                {chosen.includes(i) && <Check aria-label="Применён" />}
              </button>
            );
          })}
        </div>
        <section className="panel">
          <div className="tag">
            <Landmark size={18} />
            {applied ? "Проект реализован" : "Предложение совета"}
          </div>
          <h2>{projects[id][1]}</h2>
          <p>{projects[id][2]}</p>
          <h3>{applied ? "Если отменить проект" : "Прогноз после запуска"}</h3>
          {error && (
            <div role="alert">
              {error}
              <button onClick={() => retry(attempt + 1)}>Повторить</button>
            </div>
          )}
          {!analysis && !error && <p role="status">Сравниваем сценарии…</p>}
          {analysis && (
            <>
              {metrics.map(
                ({ name, unit }, i) =>
                  future[i] !== numbers[i] && (
                    <div className="row" key={i}>
                      {name}
                      <span>
                        {fmt(numbers[i])}
                        {unit}
                      </span>
                      <ArrowRight size={17} />
                      <b
                        style={{
                          color: future[i] > numbers[i] ? "#007554" : "#b04218",
                        }}
                      >
                        {fmt(future[i])}
                        {unit}
                      </b>
                    </div>
                  ),
              )}
              <button
                className="primary"
                disabled={busy || thinking}
                onClick={() => change({ type: "toggle", id })}
              >
                {applied ? "Отменить проект" : "Применить проект"}
                <ArrowRight size={18} />
              </button>
              <span role="status"> Активных проектов — {chosen.length}</span>
              <section className="reports">
                <h3>Заключение на 30 дней</h3>
                <p aria-live="polite">
                  {analysis.mode === "llm"
                    ? "LLM · "
                    : analysis.mode === "local"
                      ? "Локальный расчёт · "
                      : "LLM недоступна. Локальный расчёт · "}
                  {analysis.summary}
                </p>
                {llmEnabled && (
                  <button
                    disabled={busy || thinking}
                    className="how"
                    onClick={explain}
                  >
                    {thinking ? "Запрашиваем модель…" : "Объяснить через LLM"}
                  </button>
                )}
                <details>
                  <summary>Мнения экспертов и прогноз</summary>
                  <p>
                    Среднее изменение относительно сценария без вмешательства.
                    Для населения указаны жители, для остальных показателей —
                    процентные пункты.
                  </p>
                  {analysis.reports.map((r) => (
                    <div className="opinion" key={r.i}>
                      <b>
                        {r.name} · {r.vote}
                      </b>
                      <div>
                        Среднее изменение {r.delta > 0 ? "+" : ""}
                        {fmt(r.delta)} {r.i ? "п. п." : "чел."}
                      </div>
                      <div>
                        На 30-й день {fmt(analysis.end.baseline[r.i])} →{" "}
                        {fmt(analysis.end.scenario[r.i])}
                        {metrics[r.i].unit}
                      </div>
                      {r.risk && (
                        <div>
                          Минимум {fmt(r.worst)} ниже порога {fmt(r.floor)}.
                        </div>
                      )}
                      {r.mitigation && (
                        <div>
                          Компенсация — «{r.mitigation.label}» (+
                          {fmt(r.mitigation.gain)}).
                        </div>
                      )}
                    </div>
                  ))}
                </details>
              </section>
            </>
          )}
        </section>
      </div>
    </>
  );
}
export default function Workspace(props) {
  let { path, numbers } = props;
  let param = Number(new URLSearchParams(location.search).get("i") ?? 2);
  const [id, set] = useState(metrics[param] ? param : 2),
    [zoom, scale] = useState(1);
  function select(i) {
    set(i);
    history.replaceState(null, "", "?i=" + i);
  }
  const picker = <Picker {...{ select, id, numbers }} />;
  const link = (
    <a className="primary" href={"/classic/council?i=" + id}>
      Обсудить с AI-советом <ArrowRight size={18} />
    </a>
  );
  if (path === "/map")
    return (
      <div className="map">
        <div className="viewport" style={{ "--zoom": zoom }}>
          <City select={select} current={id} />
          <div className="zoom">
            {[1, -1].map((d) => (
              <button
                aria-label={d === 1 ? "Приблизить" : "Отдалить"}
                key={d}
                disabled={d === 1 ? zoom >= 1.5 : zoom <= 1}
                onClick={() => scale((z) => z + d * 0.25)}
              >
                {d === 1 ? <Plus /> : <Minus />}
              </button>
            ))}
          </div>
        </div>
        <aside className="panel">
          <h1>Карта города</h1>
          {picker}
          <p>{metrics[id].description}</p>
          {link}
        </aside>
      </div>
    );
  return (
    <div className="page">
      {path === "/council" ? (
        <Council {...props} id={id} select={select} />
      ) : (
        <>
          <h1>Дашборд</h1>
          <div className="sim">
            <p aria-live="polite">День {props.day} · Последние 16 дней</p>
            <div>
              {[1, 7, 30].map((days, j) => (
                <button
                  disabled={props.busy}
                  key={days}
                  onClick={() => props.change({ type: "advance", days })}
                >
                  {["+1 день", "+7 дней", "+30 дней"][j]}
                </button>
              ))}
            </div>
          </div>
          <Stats numbers={numbers} history={props.history} />
          <div className="grid">
            <Chart key={id} id={id} history={props.history} />
            <section className="panel">
              {picker}
              {link}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
