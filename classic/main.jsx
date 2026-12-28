import React, { lazy, Suspense, useEffect, useState, useRef } from "react";
import { ArrowUpRight, ArrowRight, Play, X, Menu, Layers3 } from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import { request, legacy } from "./client";
import { Stats, City } from "./ui";
const Workspace = lazy(() => import("./Workspace"));
const routes = {
  "/": "Главная",
  "/dashboard": "Дашборд",
  "/map": "Карта города",
  "/council": "AI-совет",
};
const base = "/classic";
const path = location.pathname.replace(/\/$/, "").slice(base.length) || "/";
function Header() {
  const [open, toggle] = useState(false);
  return (
    <header>
      <a className="brand" href={base}>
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
            href={base + (url === "/" ? "" : url)}
          >
            {title}
          </a>
        ))}
        <a href="/">CityMind 2.0</a>
      </nav>
      <a className="enter" href={path === "/" ? base + "/dashboard" : base}>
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
function Landing({ numbers, history }) {
  const dialog = useRef();
  return (
    <>
      <div className="hero">
        <City select={(i) => location.assign(base + "/map?i=" + i)} />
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
            <a className="primary" href={base + "/map"}>
              Исследовать город <ArrowRight size={20} />
            </a>
            <button className="how" onClick={() => dialog.current.showModal()}>
              <Play size={17} fill="currentColor" />
              Как это работает
            </button>
          </div>
        </div>
      </div>
      <Stats numbers={numbers} history={history} />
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
          Это учебная модель. Показатели рассчитывает симулятор, а проекты
          оценивают пять агентов. Решения сохраняются на сервере и доступны по
          cookie этого браузера.
        </p>
        <a className="primary" href={base + "/map"}>
          К карте <ArrowRight />
        </a>
      </dialog>
    </>
  );
}
export default function App() {
  const [city, set] = useState(null),
    [error, warn] = useState(""),
    [busy, pending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const seed = legacy();
    request("session", { seed }, controller.signal)
      .then((data) => {
        set(data);
        try {
          if (seed.length && seed.every((id) => data.chosen.includes(id)))
            localStorage.setItem("cm:migrated", "1");
        } catch {}
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(e.message);
      });
    return () => controller.abort();
  }, []);
  async function change(cmd) {
    if (busy) return;
    pending(true);
    try {
      set(await request("commands", { ...cmd, version: city.version }));
      warn("");
    } catch (e) {
      warn(e.message);
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <a className="skip" href="#main">
        Перейти к содержанию
      </a>
      <Header />
      <main id="main">
        {error && (
          <div role="alert" className="notice">
            Не удалось синхронизировать город. {error}{" "}
            <button onClick={() => location.reload()}>Обновить данные</button>
          </div>
        )}
        {!city ? (
          !error && <p role="status">Загружаем город…</p>
        ) : path === "/" ? (
          <Landing {...city} />
        ) : (
          <Suspense fallback={<p role="status">Загружаем город…</p>}>
            <Workspace {...city} {...{ path, change, busy }} />
          </Suspense>
        )}
      </main>
    </>
  );
}
