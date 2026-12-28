import React, { lazy, Suspense, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, ArrowRight, Play, X, Menu, Layers3 } from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import { values } from "./model";
import { Stats, City } from "./ui";
const Workspace = lazy(() => import("./Workspace"));
const routes = {
  "/": "Главная",
  "/dashboard": "Дашборд",
  "/map": "Карта города",
  "/council": "AI-совет",
};
const path = location.pathname.replace(/\/$/, "") || "/";
function Header() {
  const [open, toggle] = useState(false);
  return (
    <header>
      <a className="brand" href="/">
        <svg
          width="40"
          height="42"
          viewBox="0 0 40 42"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M1 32V15l8-5v27zM13 39V6l8-5v38l-4 2zM25 37V13l8-5v24z" />
        </svg>
        CityMind
      </a>
      <nav className={open ? "open" : ""}>
        {Object.entries(routes).map(([url, title]) => (
          <a
            key={url}
            aria-current={path === url ? "page" : undefined}
            href={url}
          >
            {title}
          </a>
        ))}
      </nav>
      <a className="enter" href={path === "/" ? "/dashboard" : "/"}>
        {path === "/" ? "Открыть платформу" : "На главную"}{" "}
        <ArrowUpRight size={18} />
      </a>
      <button
        className="menu"
        aria-label="Меню"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
    </header>
  );
}
function Landing({ numbers }) {
  const dialog = useRef();
  return (
    <>
      <div className="hero">
        <City select={(i) => location.assign("/map?i=" + i)} />
        <div className="copy">
          <div className="tag">
            <Layers3 size={17} /> Симулятор умного города
          </div>
          <h1>
            Цифровой
            <br />
            двойник <em>города</em>
          </h1>
          <p>
            Исследуйте город, меняйте инфраструктуру и&nbsp;узнавайте, как ваши
            решения повлияют на&nbsp;жизнь людей.
          </p>
          <div className="actions">
            <a className="primary" href="/map">
              Исследовать город <ArrowRight size={20} />
            </a>
            <button className="how" onClick={() => dialog.current.showModal()}>
              <Play size={17} fill="currentColor" />
              Как это работает
            </button>
          </div>
        </div>
      </div>
      <Stats numbers={numbers} />
      <dialog ref={dialog}>
        <button aria-label="Закрыть" onClick={() => dialog.current.close()}>
          <X />
        </button>
        <h2>Как работает CityMind</h2>
        <p>
          На карте выберите значок городской службы. Сравните её показатели с
          другими на дашборде.
        </p>
        <p>
          В AI-совете выберите проект и посмотрите прогноз. Примените решение,
          чтобы увидеть изменения во всех разделах.
        </p>
        <p>
          Это учебная модель. Данные и рекомендации заданы заранее, решения
          сохраняются в этом браузере.
        </p>
        <a className="primary" href="/map">
          К карте <ArrowRight />
        </a>
      </dialog>
    </>
  );
}
function read() {
  try {
    return [0, 1, 2, 3, 4].filter((i) =>
      JSON.parse(localStorage.getItem("cm:v1") || "[]").includes(i),
    );
  } catch {
    return [];
  }
}
function App() {
  const [chosen, set] = useState(read),
    [error, warn] = useState(false);
  function change(next) {
    try {
      localStorage.setItem("cm:v1", JSON.stringify(next));
      set(next);
    } catch {
      warn(true);
    }
  }
  const numbers = values(chosen);
  return (
    <>
      <a className="skip" href="#main">
        Перейти к содержанию
      </a>
      <Header />
      <main id="main">
        {error && (
          <p role="alert">
            Разрешите хранение данных сайта, чтобы применить проект.
          </p>
        )}
        {path === "/" ? (
          <Landing numbers={numbers} />
        ) : (
          <Suspense fallback={<p role="status">Загружаем город…</p>}>
            <Workspace {...{ path, numbers, chosen, change }} />
          </Suspense>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
