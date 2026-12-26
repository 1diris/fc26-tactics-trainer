import { describe, expect, it } from "bun:test";
import {
  BADGE_ICONS,
  CLUBS,
  badgeImageProblem,
  clubIdentity,
  defaultClubIdentity,
  generateClubCode,
  ownsBadgeImage,
  parseBadgeOverride,
} from "./club-identity";

describe("club identity", () => {
  it("holds the approved list: 99 clubs, three-character codes, two colours, icons from the shared set", () => {
    expect(CLUBS).toHaveLength(99);
    expect(BADGE_ICONS).toHaveLength(20);
    for (const [full, short, code, primary, secondary, icon] of CLUBS) {
      expect(full.length).toBeGreaterThan(0);
      expect(short.length).toBeGreaterThan(0);
      expect(code).toMatch(/^[A-Z0-9]{3}$/);
      expect(primary).toMatch(/^#[0-9A-F]{6}$/);
      expect(secondary).toMatch(/^#[0-9A-F]{6}$/);
      expect(primary).not.toBe(secondary);
      if (icon !== null) expect(BADGE_ICONS).toContain(icon);
    }
  });

  it("gives the owner's examples their approved identity", () => {
    expect(defaultClubIdentity("Manchester United")).toMatchObject({ shortName: "Man United", code: "MUN", primary: "#D32F3B", secondary: "#FFFFFF", icon: "horns" });
    expect(defaultClubIdentity("Real Betis")).toMatchObject({ fullName: "Real Betis Balompié", shortName: "Betis", code: "BET", icon: "crown" });
    expect(defaultClubIdentity("Newcastle United")).toMatchObject({ shortName: "Newcastle", code: "NEW", icon: "magpie" });
    expect(defaultClubIdentity("Roma")).toMatchObject({ code: "ROM", primary: "#8C2038", secondary: "#F3D447", icon: "wolf" });
  });

  it("every listed club resolves to itself by full and short name", () => {
    for (const [full, short] of CLUBS) {
      expect(defaultClubIdentity(full).fullName).toBe(full);
      expect(defaultClubIdentity(short).fullName).toBe(full);
    }
  });

  it("resolves the existing career labels as approved", () => {
    const expected = {
      "Atletico madrid": "Atlético Madrid",
      bournemouth: "AFC Bournemouth",
      Chelsea: "Chelsea",
      Dortmund: "Borussia Dortmund",
      "juventus|": "Juventus",
      "Lech Poznan": "Lech Poznań",
      "Manchester United": "Manchester United",
      "Real Betis": "Real Betis Balompié",
      "real zaragoza": "Real Zaragoza",
      Saarbrucken: "1. FC Saarbrücken",
    };
    for (const [label, full] of Object.entries(expected)) expect(defaultClubIdentity(label).fullName).toBe(full);
  });

  it("never guesses: an uncertain label stays neutral and shows its code", () => {
    expect(defaultClubIdentity("Fiontina")).toEqual({
      fullName: "Fiontina", shortName: "Fiontina", code: "FIO", primary: "#4B5563", secondary: "#F5F5F5", icon: null, imagePath: null, known: false,
    });
    expect(defaultClubIdentity("teste")).toMatchObject({ code: "TES", icon: null, known: false });
    expect(defaultClubIdentity("Paris").known).toBe(false);
    expect(defaultClubIdentity("Real").known).toBe(false);
  });

  it("a club without a clear symbol shows its code", () => {
    expect(defaultClubIdentity("Arsenal")).toMatchObject({ code: "ARS", icon: null, known: true });
    expect(defaultClubIdentity("Liverpool").icon).toBeNull();
  });

  it("makes a code and a short name for other clubs", () => {
    expect(generateClubCode("Lech Poznan")).toBe("LPO");
    expect(generateClubCode("FC København")).toBe("KOB");
    expect(generateClubCode("Sporting Clube de Portugal")).toBe("SCP");
    expect(generateClubCode("Go")).toBe("GOX");
    const long = defaultClubIdentity("Borussia Verein für Leibesübungen Testhausen 1900");
    expect(long.fullName).toBe("Borussia Verein für Leibesübungen Testhausen 1900");
    expect(long.shortName.length).toBeLessThanOrEqual(18);
    expect(long.code).toMatch(/^[A-Z0-9]{3}$/);
  });

  it("applies the owner's edits on top, and reset restores the default", () => {
    const edited = clubIdentity("Arsenal", { shortName: "Gunners", code: "AFC", primary: "#000000", secondary: "#ffffff", icon: "shield" });
    expect(edited).toMatchObject({ fullName: "Arsenal", shortName: "Gunners", code: "AFC", primary: "#000000", secondary: "#FFFFFF", icon: "shield" });
    expect(clubIdentity("Manchester United", { icon: "code" }).icon).toBeNull();
    expect(clubIdentity("Arsenal", null)).toEqual(defaultClubIdentity("Arsenal"));
  });

  it("ignores stored values that are not safe to show", () => {
    expect(parseBadgeOverride({ code: "TOOLONG", primary: "red", icon: "dragon", imagePath: "../other/x.png", shortName: "" })).toEqual({});
    expect(parseBadgeOverride("x")).toEqual({});
  });

  it("accepts JPG, PNG and WebP up to 2 MB only", () => {
    const twoMb = 2 * 1024 * 1024;
    expect(badgeImageProblem({ type: "image/jpeg", size: twoMb })).toBeNull();
    expect(badgeImageProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(badgeImageProblem({ type: "image/webp", size: 1000 })).toBeNull();
    expect(badgeImageProblem({ type: "image/jpeg", size: twoMb + 1 })).toBe("This image is larger than 2 MB. Choose a smaller one.");
    expect(badgeImageProblem({ type: "image/gif", size: 1000 })).toBe("Use a JPG, PNG or WebP image.");
    expect(badgeImageProblem({ type: "image/svg+xml", size: 1000 })).toBe("Use a JPG, PNG or WebP image.");
  });

  it("an image belongs to a career only inside that user's folder for it", () => {
    const user = "11111111-1111-1111-1111-111111111111";
    const career = "22222222-2222-2222-2222-222222222222";
    const file = "33333333-3333-3333-3333-333333333333";
    expect(ownsBadgeImage(`${user}/${career}/${file}.png`, user, career)).toBe(true);
    expect(ownsBadgeImage(`${career}/${career}/${file}.png`, user, career)).toBe(false);
    expect(ownsBadgeImage(`${user}/${user}/${file}.png`, user, career)).toBe(false);
  });
});
