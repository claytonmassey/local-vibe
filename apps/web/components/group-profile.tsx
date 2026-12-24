"use client";

import { useEffect, useRef, type ReactNode } from "react";

const COLLAPSED = 56;
const BAR = 56;
const AVATAR_REST = 148;
const AVATAR_END = 36;
const AVATAR_TOP_REST = BAR + 16;
const AVATAR_TOP_END = 10;
const AVATAR_LEFT_END = 52;
const TITLE_GAP = 14;
const TITLE_END_GAP = 10;
const TITLE_LINE_END = 22;
const TITLE_PAD = 20;
const TOOLS = 96;
const DOCK_DISTANCE = 56;

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function GroupProfile({ children }: { children: ReactNode }) {
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = header.current;
    if (!node) return;
    const root = node.closest(".group-takeover");
    let expanded = 420;
    let restTitleHeight = 40;
    let restTitleWidth = 160;
    let placeHeight = 20;
    let frame = 0;

    const measure = () => {
      const title = node.querySelector(".group-profile-title");
      const place = node.querySelector(".group-profile-place");
      if (window.scrollY < 2 && title instanceof HTMLElement) {
        restTitleHeight = Math.max(title.offsetHeight, 36);
        restTitleWidth = Math.max(title.scrollWidth, 80);
      }
      placeHeight = place instanceof HTMLElement ? place.offsetHeight : 20;
      const restTitleTop = AVATAR_TOP_REST + AVATAR_REST + TITLE_GAP;
      expanded = Math.max(COLLAPSED + 160, restTitleTop + restTitleHeight + 8 + placeHeight + 16);
      node.style.setProperty("--expanded", `${expanded}px`);
      if (root instanceof HTMLElement) root.style.paddingTop = `${expanded}px`;
    };

    const update = () => {
      frame = 0;
      const scroll = Math.max(0, window.scrollY);
      const restTitleTop = AVATAR_TOP_REST + AVATAR_REST + TITLE_GAP;
      const headerCenter = AVATAR_TOP_END + AVATAR_END / 2;
      const avatarHitAt = Math.max(0, AVATAR_TOP_REST - BAR);
      const avatarLockAt = Math.max(0, AVATAR_TOP_REST + AVATAR_REST / 2 - headerCenter);
      const titleHitAt = Math.max(avatarHitAt + 24, restTitleTop - BAR);
      const collapseEnd = titleHitAt + DOCK_DISTANCE;
      const avatarShrink = clamp((scroll - avatarHitAt) / Math.max(1, titleHitAt - avatarHitAt), 0, 1);
      const titleDockTop = headerCenter - TITLE_LINE_END / 2;
      const titleInHeader = restTitleTop - scroll <= BAR;
      const avatarSize = lerp(AVATAR_REST, AVATAR_END, avatarShrink);
      const avatarCenter = scroll < avatarLockAt ? AVATAR_TOP_REST - scroll + AVATAR_REST / 2 : headerCenter;
      const stage = node.querySelector(".group-profile-stage");
      const stageWidth = stage instanceof HTMLElement ? stage.clientWidth : node.clientWidth;
      const avatarLeft = titleInHeader ? AVATAR_LEFT_END : (stageWidth - avatarSize) / 2;
      const avatarTop = avatarCenter - avatarSize / 2;
      const titleSize = titleInHeader ? 18 : 32;
      const titleTop = titleInHeader ? titleDockTop : restTitleTop - scroll;
      const titleLeft = titleInHeader ? AVATAR_LEFT_END + AVATAR_END + TITLE_END_GAP : TITLE_PAD;
      const titleRight = titleInHeader ? TOOLS : TITLE_PAD;
      const titleHeight = titleInHeader ? TITLE_LINE_END : restTitleHeight;
      const progress = clamp(scroll / Math.max(1, collapseEnd), 0, 1);
      const titleDock = titleInHeader ? 1 : 0;

      node.style.setProperty("--p", progress.toFixed(3));
      node.style.setProperty("--avatar-dock", titleInHeader ? "1" : "0");
      node.style.setProperty("--title-dock", titleDock.toFixed(3));
      node.style.setProperty("--avatar-size", `${avatarSize}px`);
      node.style.setProperty("--avatar-left", `${avatarLeft}px`);
      node.style.setProperty("--avatar-top", `${avatarTop}px`);
      node.style.setProperty("--title-size", `${titleSize}px`);
      node.style.setProperty("--title-left", `${titleLeft}px`);
      node.style.setProperty("--title-right", `${titleRight}px`);
      node.style.setProperty("--title-top", `${titleTop}px`);
      node.style.setProperty("--place-top", `${(titleInHeader ? restTitleTop - scroll : titleTop) + restTitleHeight + 8}px`);
      node.dataset.beside = titleInHeader ? "true" : "false";
      node.dataset.top = titleInHeader ? "true" : "false";

      const scrolledHeader = Math.max(COLLAPSED, expanded - scroll);
      const contentHeader = Math.max(avatarTop + avatarSize, titleTop + titleHeight) + placeHeight + 16;
      const headerH = titleInHeader ? COLLAPSED : Math.max(COLLAPSED, Math.min(expanded, Math.max(scrolledHeader, contentHeader)));
      node.style.setProperty("--header-h", `${headerH}px`);
    };

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      update();
    };

    measure();
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (frame) window.cancelAnimationFrame(frame);
      if (root instanceof HTMLElement) root.style.paddingTop = "";
    };
  }, []);

  return <header className="group-profile" ref={header}>{children}</header>;
}
