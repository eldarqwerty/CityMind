import React, { useState } from "react";
import { metrics, projects, values, fmt } from "./model";
import { City, Stats } from "./ui";
import { ArrowRight, Check, Plus, Minus, Landmark } from "lucide-react";
function Chart({ id, value }) {
  const [sample, show] = useState(15);
  let [name, , unit, color, , data] = metrics[id];
  const series = data.map((d) => value + (d - data.at(-1)) * (id ? 1 : 400));
  const low = Math.min(...series),
    high = Math.max(...series);
  const y = (v) => 170 - ((v - low) * 145) / (high - low);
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
      {metrics.map(([name, , unit, color, Icon], i) => (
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
function Council({ chosen, change, id, select, numbers }) {
  const applied = chosen.includes(id),
    next = applied ? chosen.filter((n) => n !== id) : [...chosen, id],
    future = values(next);
  return (
    <>
      <h1>AI-совет</h1>
      <p>
        Сравните проекты и выберите, что изменить в городе. Рекомендации
        подготовлены для учебной модели.
      </p>
      <div className="grid council">
        <div className="picker">
          {projects.map(([label], i) => {
            let Icon = metrics[i][4];
            return (
              <button key={i} aria-pressed={i === id} onClick={() => select(i)}>
                <Icon color={metrics[i][3]} />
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
          {metrics.map(
            ([name, , unit], i) =>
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
          <button className="primary" onClick={() => change(next)}>
            {applied ? "Отменить проект" : "Применить проект"}
            <ArrowRight size={18} />
          </button>
          <span role="status"> Активных проектов — {chosen.length}</span>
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
    <a className="primary" href={"/council?i=" + id}>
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
          <p>{metrics[id][6]}</p>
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
          <p>Показатели учебной модели за последние 16 дней</p>
          <Stats numbers={numbers} />
          <div className="grid">
            <Chart key={id} id={id} value={numbers[id]} />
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
