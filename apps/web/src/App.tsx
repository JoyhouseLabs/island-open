import {siteName} from "./site";
import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { subSceneIds } from "@island/contracts";
import { pageTitles, paths } from "./routes";
const LampJourney = lazy(() => import("./journey/LampJourney"));
const GuidedReader = lazy(() => import("./reading/GuidedReader"));
const AdultRoom = lazy(() => import("./adult/AdultRoom"));
const HomeSession = lazy(() => import("./HomeSession"));
const VisitSession = lazy(() => import("./VisitSession"));
const GameChrome = lazy(() => import("./GameChrome"));
const LearningLayout = lazy(() => import("./learning/LearningLayout"));
const LearningHome = lazy(() => import("./learning/LearningHome"));
const TrainingCenter = lazy(() => import("./learning/TrainingCenter"));
const TrainingPlan = lazy(() => import("./learning/TrainingPlan"));
const TrainingPlayer = lazy(() => import("./learning/TrainingPlayer"));
const LearningPlayer = lazy(() => import("./learning/LearningPlayer"));
const WildernessPage = lazy(() => import("./pages/WildernessPage"));
const IslandPage = lazy(() => import("./pages/IslandPage"));
const SubScenePage = lazy(() => import("./pages/SubScenePage"));
const PackPlacePage = lazy(() => import("./pages/PackPlacePage"));
const PlacePage = lazy(() => import("./pages/PlacePage"));
const BooksPage = lazy(() => import("./pages/BooksPage"));
const BookReaderPage = lazy(() => import("./pages/BookReaderPage"));
const StoryWorkshop = lazy(() => import("./stories/StoryWorkshop"));
const StudioPage = lazy(() => import("./pages/StudioPage"));
const VisitIslandPage = lazy(() => import("./pages/VisitIslandPage"));
const VisitScenePage = lazy(() => import("./pages/VisitScenePage"));

class PageBoundary extends Component<
  { children: ReactNode; path: string },
  { failed: boolean; message: string }
> {
  state = { failed: false, message: "" };
  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return { failed: true, message };
  }
  componentDidCatch(error: unknown) {
    console.error("页面渲染失败：", error);
    const message = this.state.message;
    if (!/dynamically imported module|module script failed|importing a module script failed|loading chunk [\w-]+ failed|unable to preload css/i.test(message))
      return;
    // An open tab may reference a stale chunk after a deployment. Keep the
    // single automatic retry across remounts, including a failing lazy route.
    try {
      if (sessionStorage.getItem("island-page-reload")) return;
      sessionStorage.setItem("island-page-reload", "1");
      window.location.reload();
    } catch {
      /* The manual reload button also works when storage is unavailable. */
    }
  }
  componentDidUpdate(previous: { path: string }) {
    if (previous.path !== this.props.path && this.state.failed)
      this.setState({ failed: false, message: "" });
  }
  render() {
    return this.state.failed ? (
      <div className="scene-loading" role="alert">
        <h1>页面暂时没有打开</h1>
        <p>可以重新加载，本地草稿会保留。</p>
        {this.state.message && (
          <p className="tiny-note">{this.state.message.slice(0, 300)}</p>
        )}
        <button
          className="small-button"
          onClick={() => window.location.reload()}
        >
          重新加载
        </button>
        <Link to={paths.island}>返回主岛</Link>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  const location = useLocation();
  const path = location.pathname.replace(/\/+$/, "").toLowerCase();
  // After a pointer click, buttons give up focus: otherwise Space (jump,
  // talk, enter doorway) would re-trigger the last-clicked button instead.
  useEffect(() => {
    const blur = (e: Event) => {
      const btn = (e.target as HTMLElement)?.closest?.("button");
      if (btn && !btn.closest(".game-menu,.game-nav")) btn.blur();
    };
    document.addEventListener("pointerup", blur);
    return () => document.removeEventListener("pointerup", blur);
  }, []);
  useEffect(() => {
    const title = location.pathname.startsWith("/visit/")
      ? "朋友的家园 · 心灵家园"
      : location.pathname.startsWith("/learn") ? "学习中心 · 心灵家园"
      : location.pathname.startsWith("/packs/") ? "学习地图 · 心灵家园"
      : (pageTitles[path] ??
        "页面未找到 · 心灵家园");
    document.title=title.replace("心灵家园",()=>siteName);
  }, [location.pathname, path]);
  return (
    <PageBoundary path={location.pathname}>
      {/* One chat panel for every mode: host or visitor, any scene. */}
      {!location.pathname.startsWith("/learn") && path !== paths.wilderness && path !== paths.adult && path !== paths.lamp && path !== "/read-along" && <Suspense fallback={null}><GameChrome /></Suspense>}
      <Suspense
        fallback={
          <div className="scene-loading" role="status">
            <span>正在打开这处小天地…</span>
            <Link to={paths.island}>返回主岛</Link>
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Navigate to={paths.island} replace />} />
          <Route path="/read-along" element={<GuidedReader />} />
          <Route path={paths.adult} element={<AdultRoom key={location.key} />} />
          <Route element={<LearningLayout />}>
            <Route path="/learn/programs" element={<TrainingCenter />} />
            <Route path="/learn/programs/:programId" element={<TrainingCenter />} />
            <Route path="/learn/plans/:planId" element={<TrainingPlan />} />
            <Route path="/learn/reports/:planId" element={<TrainingPlan />} />
            <Route path="/learn/attempts/:attemptId" element={<TrainingPlayer />} />
            <Route path="/learn" element={<LearningHome />} />
            <Route path="/learn/lessons/:lessonId" element={<LearningHome />} />
            <Route path="/learn/sessions/:sessionId" element={<LearningPlayer />} />
          </Route>
          <Route element={<HomeSession key="pack" viewOnly />}>
            <Route path="/packs/:releaseId/:placeId" element={<PackPlacePage />} />
          </Route>
          <Route element={<HomeSession />}>
            <Route path={paths.stories} element={<StoryWorkshop />} />
            <Route path={paths.lamp} element={<LampJourney />} />
            <Route path={paths.island} element={<IslandPage />} />
            <Route path={paths.wilderness} element={<WildernessPage />} />
            {subSceneIds.map((scene) => (
              <Route
                key={scene}
                path={paths[scene]}
                element={<SubScenePage scene={scene} />}
              />
            ))}
            <Route path="/place/:sceneId" element={<PlacePage />} />
            <Route path="/books" element={<BooksPage />} />
            <Route path="/books/:bookId" element={<BookReaderPage />} />
            <Route path="/studio" element={<StudioPage />} />
          </Route>
          <Route element={<VisitSession />}>
            <Route path="/visit/:worldId" element={<VisitIslandPage />} />
            <Route
              path="/visit/:worldId/:scene"
              element={<VisitScenePage />}
            />
          </Route>
          <Route
            path="*"
            element={
              <div className="scene-loading">
                <h1>这处小天地尚未开放</h1>
                <p>请回到主岛，选择已开放的区域。</p>
                <Link className="small-button" to={paths.island}>
                  返回主岛
                </Link>
              </div>
            }
          />
        </Routes>
      </Suspense>
    </PageBoundary>
  );
}
