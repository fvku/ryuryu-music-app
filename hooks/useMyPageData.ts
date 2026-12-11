"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { ReleaseMasterAlbum, Score } from "@/lib/types";
import { Bookmark, Recommendation } from "@/lib/sheets";
import { buildScoreSummary, getMyReviewedAlbumNos, isSameAlbum, namesForUser, ScoreSummary } from "@/lib/score-utils";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useDataChanged } from "@/lib/data-events";
import { errorMessageOf, fetchJsonOrThrow } from "@/lib/fetch-json";
import { ReviewFilter } from "@/components/mypage/utils";

export type Tab = "listen" | "mj" | "reviewed";
export type ListenMode = "saved" | "recommend";
export type MjType = "monthly" | "japan";
export type { ReviewFilter };

/**
 * マイページの状態・データ取得・localStorage永続化（`ryuryu_mypage_filters`）を一元管理。
 * タブ/フィルターの復元順序はイニシャライズ処理内でしか成立しないため分割しない。
 */
export function useMyPageData() {
  const { data: session, status } = useSession();
  const { hasNewForYou, markForYouSeen } = useNotifications();
  const [tab, setTab] = useState<Tab>("listen");
  const [listenMode, setListenMode] = useState<ListenMode>("saved");
  // LISTEN のフィルターは SAVED / RECOMMEND で共有する
  const [listenFilter, setListenFilter] = useState<ReviewFilter>("unreviewed");
  const [listenMonthFilter, setListenMonthFilter] = useState<string>("すべて");
  const [mjType, setMjType] = useState<MjType>("monthly");
  const [mjMonthFilter, setMjMonthFilter] = useState<string>("すべて");
  const [mjAssignedOnly, setMjAssignedOnly] = useState(false);
  const [mjWritingAlbum, setMjWritingAlbum] = useState<ReleaseMasterAlbum | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [forYou, setForYou] = useState<Recommendation[]>([]);
  const [myReviewedAlbumNos, setMyReviewedAlbumNos] = useState<Set<string>>(new Set());
  const [myScores, setMyScores] = useState<Score[]>([]);
  const [albums, setAlbums] = useState<ReleaseMasterAlbum[]>([]);
  const [spotifyData, setSpotifyData] = useState<Record<string, { coverUrl: string; spotifyUrl: string }>>({});
  const [scoreSummary, setScoreSummary] = useState<ScoreSummary>({});
  const [loading, setLoading] = useState(true);
  const [selectedAlbum, setSelectedAlbum] = useState<ReleaseMasterAlbum | null>(null);
  const [reviewedSearch, setReviewedSearch] = useState("");
  const [filtersInitialized, setFiltersInitialized] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 初期化完了後のみ保存
  useEffect(() => {
    if (!filtersInitialized) return;
    try {
      localStorage.setItem("ryuryu_mypage_filters", JSON.stringify({ tab, listenMode, listenFilter, listenMonthFilter, mjType, mjMonthFilter, mjAssignedOnly }));
    } catch {}
  }, [tab, listenMode, listenFilter, listenMonthFilter, mjType, mjMonthFilter, mjAssignedOnly, filtersInitialized]);

  useEffect(() => {
    if (status !== "authenticated") return;

    async function init() {
      try {
        const userEmail = session!.user!.email!.toLowerCase();

        // 失敗を「保存したアルバムがない」などと見せないため、取れなければエラーとして再読み込みを促す
        const [bmData, albumData, forYouData, allScores] = await Promise.all([
          fetchJsonOrThrow<Bookmark[]>("/api/bookmarks"),
          fetchJsonOrThrow<ReleaseMasterAlbum[]>("/api/release-master"),
          fetchJsonOrThrow<Recommendation[]>("/api/recommendations?forUser=me"),
          fetchJsonOrThrow<Score[]>("/api/scores"),
        ]);

        setBookmarks(bmData);
        setAlbums(albumData);

        // localStorageから保存済みフィルターを復元
        const savedF = (() => { try { return JSON.parse(localStorage.getItem("ryuryu_mypage_filters") || "{}"); } catch { return {}; } })();
        // 旧構成（SAVED / FOR YOU の中にレコメンド・M/J文章）で保存された値は新しいタブへ読み替える
        if (savedF.tab === "listen" || savedF.tab === "mj" || savedF.tab === "reviewed") setTab(savedF.tab);
        else if (savedF.tab === "saved") { setTab("listen"); setListenMode("saved"); }
        else if (savedF.tab === "foryou") {
          if (savedF.forYouMode === "mj") setTab("mj");
          else { setTab("listen"); setListenMode("recommend"); }
        }
        if (savedF.listenMode === "saved" || savedF.listenMode === "recommend") setListenMode(savedF.listenMode);
        const listenF = savedF.listenFilter ?? savedF.savedFilter;
        if (listenF) setListenFilter(listenF);
        const listenM = savedF.listenMonthFilter ?? savedF.savedMonthFilter;
        if (listenM) setListenMonthFilter(listenM);
        if (savedF.mjType === "monthly" || savedF.mjType === "japan") setMjType(savedF.mjType);
        else if (savedF.mjTypeFilter === "japan") setMjType("japan");
        if (savedF.mjAssignedOnly === true) setMjAssignedOnly(true);

        // M/J 文章の月フィルター初期値：保存済み優先、なければ最新月
        const mjAlbumsLocal = albumData.filter((a) => ["採用", "J採用", "掲載", "J掲載"].includes(a.mjAdoption ?? ""));
        const mjMonthsLocal = Array.from(new Set(mjAlbumsLocal.map((a) => a.date?.substring(0, 7)).filter(Boolean))).sort().reverse();
        if (savedF.mjMonthFilter) {
          setMjMonthFilter(savedF.mjMonthFilter);
        } else if (mjMonthsLocal.length > 0) {
          setMjMonthFilter(mjMonthsLocal[0] as string);
        }

        // お知らせ（M/J担当の未執筆など）から来たときは URL の指定を優先する。
        // 例: /mypage?tab=mj&mjType=japan&assigned=1 → JAPAN の自分の担当を全月で表示
        const params = new URLSearchParams(window.location.search);
        if (params.get("tab") === "mj") setTab("mj");
        const mjTypeParam = params.get("mjType");
        if (mjTypeParam === "monthly" || mjTypeParam === "japan") setMjType(mjTypeParam);
        if (params.get("assigned") === "1") { setMjAssignedOnly(true); setMjMonthFilter("すべて"); }
        setFiltersInitialized(true);

        setForYou(forYouData.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));

        // 自分のアプリスコア一覧とレビュー済みアルバムNoセット
        const myNames = namesForUser(userEmail);
        setMyScores(allScores.filter((s) => myNames.has(s.memberName.trim().toLowerCase())));
        setMyReviewedAlbumNos(getMyReviewedAlbumNos(albumData, allScores, userEmail));

        const cached: Record<string, { coverUrl: string; spotifyUrl: string }> = {};
        albumData.forEach((a) => {
          if (a.spotifyUrl || a.coverUrl) cached[a.no] = { coverUrl: a.coverUrl, spotifyUrl: a.spotifyUrl };
        });
        if (Object.keys(cached).length > 0) setSpotifyData(cached);

        const missing = albumData.filter((a) => bmData.some((b) => isSameAlbum(a, b)) && (!a.spotifyUrl || !a.coverUrl));

        Promise.all([
          missing.length > 0
            ? fetch("/api/spotify/covers", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ albums: missing.map((a) => ({ no: a.no, title: a.title, artist: a.artist, spotifyUrl: a.spotifyUrl, coverUrl: a.coverUrl })) }),
              }).then((r) => r.ok ? r.json() : {}).then((newData: Record<string, { coverUrl: string; spotifyUrl: string }>) => {
                setSpotifyData((prev) => ({ ...prev, ...newData }));
              })
            : Promise.resolve(),

        ]);
        setScoreSummary(buildScoreSummary(allScores));
      } catch (e) {
        setLoadError(errorMessageOf(e));
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  // モーダルで保存した結果をマイページの各タブへ反映する
  useDataChanged(["scores", "bookmarks", "album"], (change) => {
    if (change.kind === "album") {
      setAlbums((prev) => prev.map((a) => (a.no === change.albumNo ? { ...a, ...change.patch } : a)));
      return;
    }
    if (change.kind === "bookmarks") {
      fetch("/api/bookmarks").then((r) => (r.ok ? r.json() : null)).then((bm: Bookmark[] | null) => {
        if (bm) setBookmarks(bm);
      }).catch(() => {});
      return;
    }
    const userEmail = session?.user?.email?.toLowerCase();
    if (!userEmail) return;
    fetch("/api/scores").then((r) => (r.ok ? r.json() : null)).then((allScores: Score[] | null) => {
      if (!allScores) return;
      const myNames = namesForUser(userEmail);
      setMyScores(allScores.filter((s) => myNames.has(s.memberName.trim().toLowerCase())));
      setMyReviewedAlbumNos(getMyReviewedAlbumNos(albums, allScores, userEmail));
      setScoreSummary(buildScoreSummary(allScores));
    }).catch(() => {});
  });

  // レコメンドの新着は LISTEN > RECOMMEND を開いた時点で既読にする
  function handleTabChange(key: Tab) {
    setTab(key);
    if (key === "listen" && listenMode === "recommend") markForYouSeen();
  }

  function handleListenModeChange(mode: ListenMode) {
    setListenMode(mode);
    if (mode === "recommend") markForYouSeen();
  }

  function handleMjSaved(updated: Partial<ReleaseMasterAlbum>) {
    if (!mjWritingAlbum) return;
    setAlbums((prev) => prev.map((a) => (a.no === mjWritingAlbum.no ? { ...a, ...updated } : a)));
  }

  return {
    // 未認証時はデータ取得が走らないため、ローディング表示は不要
    session, status, loading: status === "unauthenticated" ? false : loading, hasNewForYou, loadError,
    tab, handleTabChange,
    listenMode, handleListenModeChange,
    listenFilter, setListenFilter, listenMonthFilter, setListenMonthFilter,
    mjType, setMjType, mjMonthFilter, setMjMonthFilter, mjAssignedOnly, setMjAssignedOnly,
    mjWritingAlbum, setMjWritingAlbum, handleMjSaved,
    bookmarks, forYou, myReviewedAlbumNos, myScores, albums,
    spotifyData, scoreSummary,
    selectedAlbum, setSelectedAlbum,
    reviewedSearch, setReviewedSearch,
  };
}
