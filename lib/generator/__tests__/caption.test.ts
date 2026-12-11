import { describe, expect, it } from "vitest";
import { captionMonth, captionPages, mainCaption, pageCaption, savedTracksCaption, weeklyCaption, weeklyCaptionWorks, workLines } from "../caption";
import { fixture } from "./fixture";

const work = (title: string, artist: string, trackNo: string, track: string, text = "") => ({ title, artist, trackNo, track, text });

describe("Instagram captions", () => {
  it("reproduces the October 2026 Monthly main caption format", () => {
    const caption = mainCaption("monthly", { year: 2026, month: 10 }, [
      { no: 2, kind: "adopted", works: [work("Life 1", "Quadeca", "4", "It goes like this")] },
      { no: 3, kind: "listed", works: [work("ZIRP!", "DIIV", "8", "Evangelizer"), work("past curfew", "midwest, post death", "4", "letch")] },
    ]);
    expect(caption).toBe([
      "🎃 Monthly Selection October 2026 🎃",
      "2026年10月の新譜・おすすめ洋楽アルバム",
      "",
      "漂流音楽が選ぶ、2026年10月の一枚たち💯",
      "聴き逃してほしくないアルバムをまとめました",
      "おすすめトラックを集めたプレイリスト🎧️はプロフィールのリンクから！",
      "━━━━━━━━━",
      "💿 Life 1 / Quadeca",
      "🌟 M4「It goes like this」",
      "",
      "💿 ZIRP! / DIIV",
      "🌟 M8「Evangelizer」",
      "",
      "💿 past curfew / midwest, post death",
      "🌟 M4「letch」",
      "━━━━━━━━━",
      "あなたの今月の一枚も、教えてください。",
      "#新譜 #洋楽 #newmusic #albumoftheday #musicdiscovery",
    ].join("\n"));
  });

  it("uses the Japan heading and marks, keeping [EP] in the title", () => {
    const caption = mainCaption("japan", { year: 2026, month: 9 }, [
      { no: 2, kind: "adopted", works: [work("[EP] TOU.", "kiki vivi lily", "2", "Ms.Sunshine")] },
    ]);
    expect(caption.split("\n")[0]).toBe("🎌 Japan Release September 2026 🎌");
    expect(caption).toContain("💽 [EP] TOU. / kiki vivi lily\n🔥 M2「Ms.Sunshine」");
    expect(caption).toContain("#邦楽 #japanesemusic");
  });

  it("writes per-image captions: review text for adopted, two works for listed", () => {
    expect(pageCaption("monthly", { no: 2, kind: "adopted", works: [work("Popstar", "Tinashe", "3", "Melatonin", "本文。\n")] }))
      .toBe("✴︎\n💿 Popstar / Tinashe\n🌟 M3「Melatonin」\n\n本文。");
    expect(pageCaption("japan", { no: 5, kind: "listed", works: [work("A", "B", "1", "x"), work("C", "D", "2", "y")] }))
      .toBe("✴︎\n💽 A / B\n🔥 M1「x」\n\n💽 C / D\n🔥 M2「y」");
  });

  it("omits the track line when no track is set and tolerates an M prefix", () => {
    expect(workLines("monthly", work("A", "B", "", ""))).toEqual(["💿 A / B"]);
    expect(workLines("monthly", work("A", "B", "M3", "x"))).toEqual(["💿 A / B", "🌟 M3「x」"]);
  });

  it("follows the image order of a document and skips the cover", () => {
    const document = fixture();
    const pages = captionPages(document);
    expect(pages.map(page => [page.no, page.kind, page.works.map(value => value.title)])).toEqual([
      [2, "adopted", ["Album 0"]],
      [3, "listed", ["Album 1", "Album 2"]],
    ]);
    expect(captionMonth(document)).toEqual({ year: 2026, month: 8 });
  });

  it("lists Saved Tracks like the October post", () => {
    const caption = savedTracksCaption([{ title: "Flights", artist: "Noga Erez" }, { title: "Japan", artist: "Fontaines D.C." }]);
    expect(caption).toContain("から2曲を紹介✅\n━━━━━━━━━\n💿 Flights / Noga Erez\n💿 Japan / Fontaines D.C.\n━━━━━━━━━");
    expect(caption.endsWith("\n\n#newmusic #newrelease #releaseradar #discovermusic #newmusicalert")).toBe(true);
  });

  it("reproduces the Week 50 Weekly caption format", () => {
    const caption = weeklyCaption({ year: 2026, number: 50 }, {
      feature: [work("VISIONS IN THE NIGHT", "Kid Cudi", "", ""), work("冬玉", "折坂悠太", "", "")],
      others: [work("HALLELUJAH", "Yogee New Waves", "", ""), work("[EP] Savanna", "Bialystocks", "", "")],
    });
    expect(caption).toBe([
      "🌊 New Release 2026 Week 50 🌊",
      "今週の新譜・おすすめリリース",
      "",
      "2026年第50週、漂流音楽が選ぶ今週の新譜🔥",
      "━━━━━━━━━",
      "📀 VISIONS IN THE NIGHT / Kid Cudi",
      "📀 冬玉 / 折坂悠太",
      "━━━━━━━━━",
      "そのほかの注目リリース",
      "HALLELUJAH / Yogee New Waves",
      "[EP] Savanna / Bialystocks",
      "━━━━━━━━━",
      "今週、楽しみにしている一枚を教えてください。",
      "#新譜 #newmusic #newrelease #musicdiscovery",
    ].join("\n"));
  });

  it("takes Weekly works in page order", () => {
    const document = fixture();
    document.series = "weekly";
    document.pages = [
      { id: crypto.randomUUID(), kind: "feature", itemIds: [document.items[1].id], bgColor: null },
      { id: crypto.randomUUID(), kind: "others", itemIds: [document.items[2].id, document.items[0].id], bgColor: null },
    ];
    const works = weeklyCaptionWorks(document);
    expect(works.feature.map(value => value.title)).toEqual(["Album 1"]);
    expect(works.others.map(value => value.title)).toEqual(["Album 2", "Album 0"]);
  });
});
