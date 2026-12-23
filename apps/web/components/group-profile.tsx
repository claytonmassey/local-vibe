"use client";

import { useEffect, useRef, type ReactNode } from "react";

const COLLAPSED = 56;
const BAR = 56;
const AVATAR_REST = 148;
const AVATAR_SMALL = 36;
const AVATAR_TOP_REST = BAR + 32;
const AVATAR_TOP_END = 10;
const AVATAR_LEFT_END = 52;
const TITLE_GAP = 14;
const TITLE_END_GAP = 10;

function lerp(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smooth(progress: number) {
  const t = clamp(progress, 0, 1);
  return t * t * (3 - 2 * t);
}

function phase(progress: number, start: number, end: number) {
  return smooth((progress - start) / (end - start));
}

export function GroupProfile({ children }: { children: ReactNode }) {
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = header.current;
    if (!node) return;
    const root = node.closest(".group-takeover");
    let expanded = 340;
    let restTitleHeight = 40;
    let restTextWidth = 280;
    let frame = 0;

    const measure = () => {
      const title = node.querySelector(".group-profile-title");
      const place = node.querySelector(".group-profile-place");
      if (window.scrollY < 2 && title instanceof HTMLElement) {
        restTitleHeight = Math.max(title.offsetHeight, 36);
        const range = document.createRange();
        range.selectNodeContents(title);
        restTextWidth = Math.ceil(range.getBoundingClientRect().width);
      }
      const placeHeight = place instanceof HTMLElement ? place.offsetHeight : 20;
      expanded = Math.max(AVATAR_TOP_REST + AVATAR_REST + TITLE_GAP + restTitleHeight + 8 + placeHeight + 18, 320);
      node.style.setProperty("--expanded", `${expanded}px`);
      if (root instanceof HTMLElement) root.style.paddingTop = `${expanded}px`;
    };

    const update = () => {
      frame = 0;
      const distance = Math.max(1, expanded - COLLAPSED);
      const progress = clamp(window.scrollY / distance, 0, 1);
      const stage = node.querySelector(".group-profile-stage");
      const title = node.querySelector(".group-profile-title");
      const stageWidth = stage instanceof HTMLElement ? stage.clientWidth : node.clientWidth;
      const avatarMove = phase(progress, 0, 0.62);
      const titleShift = phase(progress, 0.04, 0.5);
      const titleBeside = phase(progress, 0.5, 0.68);
      const titleRise = phase(progress, 0.68, 0.88);
      const avatarSize = lerp(AVATAR_REST, AVATAR_SMALL, avatarMove);
      const avatarLeft = lerp((stageWidth - AVATAR_REST) / 2, AVATAR_LEFT_END, avatarMove);
      const avatarTop = lerp(AVATAR_TOP_REST, AVATAR_TOP_END, avatarMove);
      const textWidth = Math.min(stageWidth, Math.max(restTextWidth, 48));
      const followWidth = lerp(stageWidth, textWidth, titleShift);
      const followCenter = lerp(stageWidth / 2, avatarLeft + avatarSize / 2, titleShift);
      const followLeft = clamp(followCenter - followWidth / 2, 0, Math.max(0, stageWidth - followWidth));
      const textLeft = followLeft + Math.max(0, (followWidth - textWidth) / 2);
      const besideLeft = avatarLeft + avatarSize + TITLE_END_GAP;
      const moving = titleShift > 0 || titleBeside > 0 || titleRise > 0;
      const titleLeft = titleBeside > 0 || titleRise > 0 ? lerp(textLeft, besideLeft, Math.max(titleBeside, titleRise)) : moving ? textLeft : 0;
      const titleRight = titleBeside > 0 || titleRise > 0
        ? lerp(Math.max(0, stageWidth - textLeft - textWidth), 96, Math.max(titleBeside, titleRise))
        : moving ? Math.max(0, stageWidth - textLeft - textWidth) : 0;
      node.style.setProperty("--p", progress.toFixed(3));
      node.style.setProperty("--avatar-size", `${avatarSize}px`);
      node.style.setProperty("--avatar-left", `${avatarLeft}px`);
      node.style.setProperty("--avatar-top", `${avatarTop}px`);
      node.style.setProperty("--title-left", `${titleLeft}px`);
      node.style.setProperty("--title-right", `${titleRight}px`);
      node.style.setProperty("--title-size", `${lerp(32, 18, phase(progress, 0, 0.88))}px`);
      node.dataset.beside = moving ? "true" : "false";
      node.dataset.top = titleRise >= 0.98 ? "true" : "false";
      const titleHeight = title instanceof HTMLElement ? title.offsetHeight : restTitleHeight;
      const followTop = avatarTop + avatarSize + TITLE_GAP;
      const besideTop = avatarTop + (avatarSize - Math.min(titleHeight, 24)) / 2;
      const titleTop = titleRise > 0 ? lerp(followTop, besideTop, titleRise) : followTop;
      node.style.setProperty("--title-top", `${titleTop}px`);
      node.style.setProperty("--place-top", `${titleTop + titleHeight + 8}px`);
      const settled = lerp(expanded, COLLAPSED, phase(progress, 0, 1));
      const clearance = Math.max(avatarTop + avatarSize, titleTop + titleHeight) + 12;
      const headerHeight = progress <= 0 ? expanded : Math.max(COLLAPSED, Math.min(expanded, Math.max(settled, clearance)));
      node.style.setProperty("--header-h", `${headerHeight}px`);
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
