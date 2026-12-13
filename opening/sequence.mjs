import { FIRST_KNOCK, GAP, canReply, railCaption, knock, knockTwice } from './rail.mjs';
import { createBoatAudio } from './boat-audio.mjs';

// Presentation adapter for the landing's simulation clock. No wall-clock timers or saved input.
export function createSequence({ audio, isRunning }) {
  const ambience = createBoatAudio();
  const byId = (id) => document.getElementById(id);
  const answer = byId('railAnswer'),
    speaker = byId('railSpeaker'),
    line = byId('railLine');
  const subtitle = byId('cineSub'),
    progress = byId('reelElapsed'),
    ticks = byId('railBeats');
  const cues = [FIRST_KNOCK, FIRST_KNOCK + GAP, 26.42, 26.42 + GAP];
  let cursor = 0,
    repliedAt = null,
    time = 0;
  function paint() {
    const text = railCaption(time, repliedAt);
    if (text && line.textContent !== text[1]) {
      speaker.textContent = text[0];
      line.textContent = text[1];
    }
    subtitle.style.opacity = text ? '1' : '0';
    subtitle.setAttribute('aria-hidden', String(!text));
    answer.hidden = repliedAt !== null || !canReply(time);
    const pulse =
      repliedAt !== null && time - repliedAt < 1.05
        ? time - repliedAt
        : time - (time >= 26.42 ? 26.42 : FIRST_KNOCK);
    const visible = pulse >= 0 && pulse < 1.05;
    ticks.hidden = !visible;
    if (visible) ticks.classList.toggle('pair', pulse >= GAP);
  }
  function respond() {
    if (!isRunning() || answer.hidden || repliedAt !== null || !canReply(time)) return;
    repliedAt = time;
    if (!audio.muted) knockTwice(audio.ctx, audio.master, 0.82);
    paint();
  }
  answer.addEventListener('click', respond);
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isRunning() || e.repeat || e.altKey || e.ctrlKey || e.metaKey || answer.hidden) return;
      if (
        e.code === 'KeyE' ||
        (e.target === answer && ['Space', 'Enter', 'NumpadEnter'].includes(e.code))
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        respond();
      }
    },
    true,
  );
  return {
    get repliedAt() {
      return repliedAt;
    },
    silence() {
      ambience.reset();
    },
    get answered() {
      return repliedAt !== null;
    },
    reset() {
      ambience.reset();
      cursor = 0;
      repliedAt = null;
      time = 0;
      progress.style.transform = 'scaleX(0)';
      paint();
    },
    advance(t, duration) {
      time = t;
      ambience.advance(t, audio.ctx, audio.master, audio.muted);
      while (cursor < cues.length && cues[cursor] <= time) {
        // During a seek, avoid stacking old sounds on top of the current line.
        if (time - cues[cursor] < 0.1 && !audio.muted)
          knock(audio.ctx, audio.master, 0, cursor % 2 ? 0.97 : 1);
        cursor++;
      }
      progress.style.transform = 'scaleX(' + Math.min(1, t / duration) + ')';
      paint();
    },
  };
}
