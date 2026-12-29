import { scoreHeadline } from "./ScoreRing";

export interface ShareCardParams {
  songId: string;
  songTitle: string;
  score: number;
  coverage: number;
  coachName: string;
  coachColor: string;
  streak: number;
}

function readToken(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function loadLogoImage(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/soundstruck-favicon.svg";
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export async function generateShareCardBlob(params: ShareCardParams): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const bg = readToken("--ss-bg", "#0b0b10");
  const bgRaised = readToken("--ss-bg-raised", "#13131a");
  const text = readToken("--ss-text", "#f5f5f7");
  const textMuted = readToken("--ss-text-muted", "rgba(245, 245, 247, 0.62)");
  const textFaint = readToken("--ss-text-faint", "rgba(245, 245, 247, 0.4)");
  const border = readToken("--ss-border-strong", "rgba(255, 255, 255, 0.16)");
  const coachToken = readToken("--ss-coach", "#a259ff");
  const targetToken = readToken("--ss-target", "#1abcfe");
  const hitToken = readToken("--ss-hit", "#0acf83");
  const closeToken = readToken("--ss-close", "#ffc700");
  const missToken = readToken("--ss-miss", "#ff7262");

  const clampedScore = Math.max(0, Math.min(100, Math.round(params.score)));
  const bandColor =
    clampedScore >= 85 ? hitToken : clampedScore >= 60 ? closeToken : missToken;

  // Stage background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient radial glows
  const glowTop = ctx.createRadialGradient(220, 180, 20, 220, 180, 560);
  glowTop.addColorStop(0, "rgba(162, 89, 255, 0.22)");
  glowTop.addColorStop(1, "rgba(11, 11, 16, 0)");
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBottom = ctx.createRadialGradient(880, 1150, 20, 880, 1150, 540);
  glowBottom.addColorStop(0, "rgba(26, 188, 254, 0.18)");
  glowBottom.addColorStop(1, "rgba(11, 11, 16, 0)");
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  // Card surface
  const cardX = 72;
  const cardY = 84;
  const cardW = W - cardX * 2;
  const cardH = H - cardY * 2;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = bgRaised;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header: Logo mark + wordmark
  const logoImg = await loadLogoImage();
  const headerY = cardY + 72;
  const logoSize = 64;
  const logoX = cardX + 64;
  if (logoImg) {
    ctx.drawImage(logoImg, logoX, headerY, logoSize, logoSize);
  } else {
    drawRoundedRect(ctx, logoX, headerY, logoSize, logoSize, 14);
    ctx.fillStyle = coachToken;
    ctx.fill();
  }

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = text;
  ctx.font = '700 38px "Bricolage Grotesque", "Inter", sans-serif';
  ctx.fillText("SoundStruck", logoX + logoSize + 20, headerY + logoSize / 2);

  // Song title
  ctx.textAlign = "center";
  ctx.fillStyle = textMuted;
  ctx.font = '500 28px "Inter", sans-serif';
  ctx.fillText("VOCAL SESSION", W / 2, cardY + 230);

  ctx.fillStyle = text;
  ctx.font = '700 54px "Bricolage Grotesque", "Inter", sans-serif';
  ctx.fillText(params.songTitle, W / 2, cardY + 296, cardW - 120);

  // Score ring
  const cx = W / 2;
  const cy = cardY + 565;
  const ringR = 178;
  const ringStroke = 24;

  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = border;
  ctx.lineWidth = ringStroke;
  ctx.stroke();

  if (clampedScore > 0) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (Math.PI * 2 * clampedScore) / 100;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, startAngle, endAngle);
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = ringStroke;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Score number
  ctx.fillStyle = bandColor;
  ctx.font = '800 144px "Bricolage Grotesque", "Inter", sans-serif';
  ctx.fillText(String(clampedScore), cx, cy - 10);

  ctx.fillStyle = textFaint;
  ctx.font = '500 28px "JetBrains Mono", monospace';
  ctx.fillText("/ 100", cx, cy + 84);

  // Headline
  ctx.fillStyle = text;
  ctx.font = '700 44px "Bricolage Grotesque", "Inter", sans-serif';
  ctx.fillText(scoreHeadline(clampedScore), cx, cardY + 835);

  // Metadata pills row: Coach, Coverage, Streak
  const pillsY = cardY + 930;
  const pillH = 74;
  const pillGap = 20;
  const pillW = (cardW - 128 - pillGap * 2) / 3;
  const startX = cardX + 64;

  const pills = [
    {
      label: "COACH",
      value: params.coachName,
      accent: params.coachColor || coachToken,
    },
    {
      label: "COVERAGE",
      value: `${Math.round(params.coverage * 100)}%`,
      accent: targetToken,
    },
    {
      label: "STREAK",
      value: `${params.streak} day${params.streak === 1 ? "" : "s"}`,
      accent: hitToken,
    },
  ];

  pills.forEach((pill, idx) => {
    const px = startX + idx * (pillW + pillGap);
    drawRoundedRect(ctx, px, pillsY, pillW, pillH + 26, 20);
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = textFaint;
    ctx.font = '600 20px "Inter", sans-serif';
    ctx.fillText(pill.label, px + pillW / 2, pillsY + 30);

    ctx.fillStyle = pill.accent;
    ctx.font = '600 30px "JetBrains Mono", "Inter", monospace';
    ctx.fillText(pill.value, px + pillW / 2, pillsY + 68, pillW - 24);
  });

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = textFaint;
  ctx.font = '500 24px "Inter", sans-serif';
  ctx.fillText("Real-time vocal coaching in your browser", cx, cardY + cardH - 64);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not generate score card PNG"));
    }, "image/png");
  });
}

export async function shareScoreCard(
  params: ShareCardParams,
): Promise<"shared" | "downloaded"> {
  const blob = await generateShareCardBlob(params);
  const fileName = `soundstruck-${params.songId}.png`;
  const file = new File([blob], fileName, { type: "image/png" });

  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };

  if (typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: "My SoundStruck Score",
        text: `I scored ${Math.round(params.score)} on "${params.songTitle}" in SoundStruck!`,
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      // Fall back to download on share failure
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
