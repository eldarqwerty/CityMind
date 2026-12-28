import React, { useState } from "react";
import { metrics, fmt, pins } from "./model";
export function City({ select, current }) {
  const [failed, error] = useState(false);
  return (
    <div className="city">
      {failed ? (
        <button className="retry" onClick={() => error(false)}>
          Загрузить карту снова
        </button>
      ) : (
        <img
          src="/city.webp"
          alt="Модель города на двух берегах реки"
          width="1536"
          height="1024"
          fetchPriority="high"
          onError={() => error(true)}
        />
      )}
      {pins.map(([x, y], i) => {
        const { name: label, color, Icon } = metrics[i];
        return (
          <button
            key={i}
            style={{ left: x + "%", top: y + "%", "--tone": color }}
            className="pin"
            aria-label={label}
            aria-pressed={current === i}
            onClick={() => select(i)}
          >
            <Icon size={21} />
            <span>{label}</span>
            <svg width="24" height="53" aria-hidden="true">
              <path d="M12 0V41" stroke="currentColor" strokeWidth="2" />
              <circle cx="12" cy="41" r="12" fill="currentColor" opacity=".3" />
              <circle
                cx="12"
                cy="41"
                r="6"
                stroke="white"
                strokeWidth="2"
                fill="currentColor"
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
export function Stats({ numbers, history }) {
  return (
    <section className="stats" aria-label="Показатели города">
      {[0, 2, 1, 3].map((i) => {
        let { name: label, color, Icon } = metrics[i],
          data = history.map((row) => row[i]),
          low = Math.min(...data),
          range = Math.max(...data) - low,
          points = data
            .map(
              (v, j) =>
                j * 7 + "," + (range ? 50 - (40 * (v - low)) / range : 30),
            )
            .join(" ");
        return (
          <a href={"/classic/dashboard?i=" + i} key={i} style={{ "--tone": color }}>
            <div>
              <Icon size={19} />
              {label}
            </div>
            <strong>
              {fmt(numbers[i])}
              {metrics[i].unit}
            </strong>
            <svg viewBox="0 0 105 60" aria-hidden="true">
              <defs>
                <linearGradient id={"g" + i} x2="0" y2="1">
                  <stop stopColor={color} stopOpacity=".26" />
                  <stop offset="1" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={"0,60 " + points + " 105,60"}
                fill={"url(#g" + i + ")"}
              />
              <polyline
                points={points}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        );
      })}
    </section>
  );
}
