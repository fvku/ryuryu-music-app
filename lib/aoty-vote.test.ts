import { describe, expect, it } from "vitest";
import { buildRankWrites, initialOrder, parseAotyTab, parseRank, submitStateOf, totalFormula, validateOrder } from "./aoty-vote";

// 実際のタブと同じ並び（A〜AF）。メンバー名はG〜L（順位）とV〜AA（短評）の2回出てくる
const HEADER = [
  "Date", "洋邦", "", "Title", "Artist", "Body",
  "Kwisoo", "Meri", "Kohei", "Eddie", "Hanawa", "Kaede", "評価点",
  "WEEK", "Ratings", "M/J採用", "ASSIGN", "M Number", "Track", "M/J採用（220−300）", "文字数",
  "Kwisoo", "Meri", "Kohei", "Eddie", "Hanawa", "Kaede", "くいすー個人用", "Spotify", "", "UID", "AOTY候補状態",
];

function row(o: { title: string; uid: string; ranks?: (string | number)[]; kohei?: string }): string[] {
  const r = Array(HEADER.length).fill("");
  r[0] = "2026/08/21";
  r[3] = o.title;
  r[4] = `${o.title} artist`;
  (o.ranks ?? []).forEach((v, i) => { r[6 + i] = String(v); });
  r[23] = o.kohei ?? "";
  r[28] = "https://open.spotify.com/album/x";
  r[29] = `https://i.scdn.co/image/${o.uid}`;
  r[30] = o.uid;
  r[31] = "候補";
  return r;
}

describe("決選投票タブの読み方", () => {
  it("1回目のメンバー名を順位の列、2回目を短評の列として読む", () => {
    const tab = parseAotyTab([HEADER, row({ title: "A", uid: "u1", ranks: ["", "", 2], kohei: "8.5 よい" })]);
    expect(tab.rankCol.Kwisoo).toBe(6);
    expect(tab.rankCol.Kaede).toBe(11);
    expect(tab.totalCol).toBe(12);
    const a = tab.albums[0];
    expect(a.rowNum).toBe(2);
    expect(a.ranks.Kohei).toBe(2);
    expect(a.ranks.Meri).toBeNull();
    expect(a.comments.Kohei).toBe("8.5 よい");
    expect(a.coverUrl).toBe("https://i.scdn.co/image/u1");
  });

  it("UIDか作品名の無い行は飛ばし、行番号はシートの行のまま", () => {
    const tab = parseAotyTab([HEADER, row({ title: "", uid: "" }), row({ title: "B", uid: "u2" })]);
    expect(tab.albums.map((a) => [a.uid, a.rowNum])).toEqual([["u2", 3]]);
  });

  it("見出しが欠けていたら、何が無いかを言って止める", () => {
    const header = HEADER.map((h) => (h === "UID" ? "" : h));
    expect(() => parseAotyTab([header])).toThrow("UID");
  });

  it("UIDの重複は止める", () => {
    expect(() => parseAotyTab([HEADER, row({ title: "A", uid: "u1" }), row({ title: "B", uid: "u1" })])).toThrow("重複");
  });

  it("順位は1以上の整数だけ", () => {
    expect(parseRank("3")).toBe(3);
    expect(parseRank("0")).toBeNull();
    expect(parseRank("8.5 よい")).toBeNull();
    expect(parseRank("")).toBeNull();
  });
});

describe("提出状況と最初の並び", () => {
  const tab = parseAotyTab([
    HEADER,
    row({ title: "A", uid: "a", ranks: ["", "", 2], kohei: "7" }),
    row({ title: "B", uid: "b", ranks: ["", "", 1], kohei: "9" }),
    row({ title: "C", uid: "c", ranks: ["", "", ""], kohei: "8" }),
  ]);

  it("全作品に順位があれば提出済み、一部なら途中、無ければ未提出", () => {
    expect(submitStateOf(tab, "Kohei")).toBe("partial");
    expect(submitStateOf(tab, "Meri")).toBe("none");
  });

  it("記入済みの順位があればその順、順位の無い作品は後ろ", () => {
    expect(initialOrder(tab, "Kohei")).toEqual({ order: ["b", "a", "c"], declined: [] });
  });

  it("辞退は順位の並びから外し、シートの並びで別に返す。辞退も記入済みに数える", () => {
    const t = parseAotyTab([
      HEADER,
      row({ title: "A", uid: "a", ranks: ["", "", "辞退"] }),
      row({ title: "B", uid: "b", ranks: ["", "", 1] }),
      row({ title: "C", uid: "c", ranks: ["", "", "辞退"] }),
    ]);
    expect(t.albums[0].declined.Kohei).toBe(true);
    expect(t.albums[0].ranks.Kohei).toBeNull();
    expect(initialOrder(t, "Kohei")).toEqual({ order: ["b"], declined: ["a", "c"] });
    expect(submitStateOf(t, "Kohei")).toBe("submitted");
  });

  it("順位が無ければ自分の点数の高い順、点数なしはシートの並びで後ろ", () => {
    const t = parseAotyTab([
      HEADER,
      row({ title: "A", uid: "a", kohei: "" }),
      row({ title: "B", uid: "b", kohei: "7.5 いい" }),
      row({ title: "C", uid: "c", kohei: "9" }),
    ]);
    expect(initialOrder(t, "Kohei")).toEqual({ order: ["c", "b", "a"], declined: [] });
  });
});

describe("提出と書き込み", () => {
  const tab = parseAotyTab([HEADER, row({ title: "A", uid: "a" }), row({ title: "B", uid: "b" })]);

  it("全作品を1回ずつ含む並びだけ受け付ける", () => {
    expect(validateOrder(tab, ["b", "a"]).ok).toBe(true);
    expect(validateOrder(tab, ["a"]).ok).toBe(false);
    expect(validateOrder(tab, ["a", "a"]).ok).toBe(false);
    expect(validateOrder(tab, ["a", "x"]).ok).toBe(false);
    expect(validateOrder(tab, "a").ok).toBe(false);
    expect(validateOrder(tab, ["b"], ["a"]).ok).toBe(true);
    expect(validateOrder(tab, [], ["a", "b"]).ok).toBe(true);
    expect(validateOrder(tab, ["a"], ["a", "b"]).ok).toBe(false);
    expect(validateOrder(tab, ["a", "b"], "x").ok).toBe(false);
  });

  it("自分の列に順位、評価点の列にG〜Lの平均の数式を、UIDの行へ書く", () => {
    const writes = buildRankWrites(tab, "Kohei", ["b", "a"], [], "AOTY洋楽_決選投票");
    expect(writes).toEqual([
      { range: "'AOTY洋楽_決選投票'!I3", values: [[1]] },
      { range: "'AOTY洋楽_決選投票'!M3", values: [['=IF(COUNT(G3:L3)=0,"",AVERAGE(G3:L3))']] },
      { range: "'AOTY洋楽_決選投票'!I2", values: [[2]] },
      { range: "'AOTY洋楽_決選投票'!M2", values: [['=IF(COUNT(G2:L2)=0,"",AVERAGE(G2:L2))']] },
    ]);
  });

  it("辞退した作品には「辞退」と書き、順位は残りで1から振る", () => {
    const writes = buildRankWrites(tab, "Kohei", ["b"], ["a"], "T");
    expect(writes.filter((w) => w.range.includes("!I"))).toEqual([
      { range: "'T'!I3", values: [[1]] },
      { range: "'T'!I2", values: [["辞退"]] },
    ]);
  });

  it("順位の列が離れていても合計の数式は6人分", () => {
    const t = { ...tab, rankCol: { ...tab.rankCol, Kaede: 20 } };
    expect(totalFormula(t, 5)).toBe('=IF(COUNT(G5,H5,I5,J5,K5,U5)=0,"",AVERAGE(G5,H5,I5,J5,K5,U5))');
  });
});
