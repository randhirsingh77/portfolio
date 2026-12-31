// Footer year
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Highlight the side-nav link for the section currently in view
const sideLinks = document.querySelectorAll(".side-link");
const linkById = {};
sideLinks.forEach((a) => {
  const href = a.getAttribute("href");
  if (href && href.startsWith("#")) linkById[href.slice(1)] = a;
});
const navObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        sideLinks.forEach((a) => a.classList.remove("active"));
        const link = linkById[entry.target.id];
        if (link) link.classList.add("active");
      }
    });
  },
  { rootMargin: "-30% 0px -60% 0px" }
);
document.querySelectorAll("main section[id]").forEach((s) => navObserver.observe(s));

// Contact form — send via FormSubmit AJAX so visitors stay on the page
const form = document.getElementById("contactForm");
const status = document.getElementById("formStatus");
const sendBtn = document.getElementById("sendBtn");

if (form && status && sendBtn) form.addEventListener("submit", async (e) => {
  e.preventDefault();
  status.textContent = "";
  status.className = "form-status";
  sendBtn.disabled = true;
  sendBtn.textContent = "Sending…";

  const data = Object.fromEntries(new FormData(form).entries());
  try {
    const res = await fetch(form.action.replace("formsubmit.co/", "formsubmit.co/ajax/"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("send failed");
    form.reset();
    status.textContent = "Thanks — your message has been sent. I'll get back to you soon.";
    status.classList.add("ok");
  } catch (err) {
    status.textContent =
      "That didn't go through. Please email me directly using the address above.";
    status.classList.add("err");
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = "Send message";
  }
});

// Recent GitHub activity — live public events from GitHub, with the saved
// snapshot in github-activity.json as a fallback if the API is unreachable,
// rate-limited, or returns nothing I can show.
const activityList = document.getElementById("activityList");
if (activityList) {
  const relTime = (iso) => {
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return "";
    const secs = Math.floor((Date.now() - then) / 1000);
    if (secs < 60) return "just now";
    if (secs < 3600) return Math.floor(secs / 60) + "m ago";
    if (secs < 86400) return Math.floor(secs / 3600) + "h ago";
    const days = Math.floor(secs / 86400);
    if (days === 1) return "1 day ago";
    if (days < 30) return days + " days ago";
    const months = Math.floor(days / 30);
    if (months < 12) return months === 1 ? "1 month ago" : months + " months ago";
    const years = Math.floor(months / 12);
    return years === 1 ? "1 year ago" : years + " years ago";
  };

  // Only ever link to github.com, whatever a payload or snapshot claims.
  const safeGitHubUrl = (url) =>
    typeof url === "string" && url.startsWith("https://github.com/") ? url : null;

  const shortText = (text) => {
    const oneLine = String(text || "").split("\n")[0].trim();
    return oneLine.length > 90 ? oneLine.slice(0, 87).trimEnd() + "…" : oneLine;
  };

  // Map one public-events API item to the { text, url, at } shape the list
  // renders (the same shape the snapshot file uses). Anything malformed or
  // of a type I don't show returns null and is skipped.
  const mapGitHubEvent = (ev) => {
    if (!ev || typeof ev !== "object") return null;
    const fullName = ev.repo && ev.repo.name;
    if (typeof fullName !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) {
      return null;
    }
    if (!ev.created_at || !Number.isFinite(new Date(ev.created_at).getTime())) return null;
    const repoUrl = "https://github.com/" + fullName;
    // My own repos read by their short name; anyone else's keep the owner.
    const repo = fullName.startsWith("randhirsingh77/")
      ? fullName.slice("randhirsingh77/".length)
      : fullName;
    const payload = ev.payload && typeof ev.payload === "object" ? ev.payload : {};

    if (ev.type === "PushEvent") {
      const commits = Array.isArray(payload.commits)
        ? payload.commits.filter(
            (c) =>
              c &&
              typeof c.sha === "string" &&
              /^[0-9a-f]{7,64}$/i.test(c.sha) &&
              typeof c.message === "string" &&
              c.message
          )
        : [];
      if (commits.length) {
        const latest = commits[commits.length - 1];
        const extra = commits.length > 1 ? " (+" + (commits.length - 1) + " more)" : "";
        return {
          text: "Pushed to " + repo + ": " + shortText(latest.message) + extra,
          url: repoUrl + "/commit/" + latest.sha,
          at: ev.created_at,
        };
      }
      // A push payload without a commit list still names its head commit.
      if (typeof payload.head === "string" && /^[0-9a-f]{7,64}$/i.test(payload.head)) {
        const count = Number.isInteger(payload.size) && payload.size > 0 ? payload.size : null;
        return {
          text: count
            ? "Pushed " + count + (count === 1 ? " commit" : " commits") + " to " + repo
            : "Pushed to " + repo,
          url: repoUrl + "/commit/" + payload.head,
          at: ev.created_at,
        };
      }
      return null;
    }

    if (ev.type === "CreateEvent") {
      if (payload.ref_type === "repository") {
        return { text: "Created repository " + repo, url: repoUrl, at: ev.created_at };
      }
      if ((payload.ref_type === "branch" || payload.ref_type === "tag") && payload.ref) {
        return {
          text: "Created " + payload.ref_type + " " + shortText(payload.ref) + " in " + repo,
          url: repoUrl,
          at: ev.created_at,
        };
      }
      return null;
    }

    return null;
  };

  const renderActivity = (events) => {
    activityList.innerHTML = "";
    events.slice(0, 10).forEach((ev) => {
      const li = document.createElement("li");
      li.className = "activity-item";
      const a = document.createElement("a");
      a.href = ev.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = ev.text;
      const when = document.createElement("span");
      when.className = "activity-when";
      when.textContent = relTime(ev.at);
      li.appendChild(a);
      li.appendChild(when);
      activityList.appendChild(li);
    });
  };

  const renderActivityFallback = () => {
    activityList.innerHTML = "";
    const li = document.createElement("li");
    li.className = "activity-item activity-empty";
    li.textContent = "See my latest work on GitHub: ";
    const a = document.createElement("a");
    a.href = "https://github.com/randhirsingh77";
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "github.com/randhirsingh77";
    li.appendChild(a);
    activityList.appendChild(li);
  };

  const fetchJson = async (url, options) => {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch(url, {
        ...options,
        ...(controller ? { signal: controller.signal } : {}),
      });
      // A 403 here is usually GitHub's unauthenticated rate limit; either
      // way the snapshot below is the honest fallback.
      if (!res.ok) throw new Error("request failed: " + res.status);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const loadLiveActivity = async () => {
    const data = await fetchJson(
      "https://api.github.com/users/randhirsingh77/events/public?per_page=30",
      { headers: { Accept: "application/vnd.github+json" } }
    );
    if (!Array.isArray(data)) throw new Error("unexpected response");
    const events = data.map(mapGitHubEvent).filter(Boolean);
    if (!events.length) throw new Error("no activity to show");
    return events;
  };

  const loadSnapshotActivity = async () => {
    const data = await fetchJson("github-activity.json");
    const events = ((data && data.events) || []).filter(
      (ev) =>
        ev &&
        typeof ev.text === "string" &&
        ev.text &&
        safeGitHubUrl(ev.url) &&
        Number.isFinite(new Date(ev.at).getTime())
    );
    if (!events.length) throw new Error("empty snapshot");
    return events;
  };

  loadLiveActivity()
    .catch(() => loadSnapshotActivity())
    .then(renderActivity)
    .catch(renderActivityFallback);
}

// Cursor spotlight (desktop pointers only)
const spotlight = document.getElementById("spotlight");
if (spotlight && window.matchMedia("(pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let ticking = false;
  window.addEventListener("mousemove", (e) => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      spotlight.style.setProperty("--mx", e.clientX + "px");
      spotlight.style.setProperty("--my", e.clientY + "px");
      ticking = false;
    });
  });
} else if (spotlight) {
  spotlight.remove();
}

// Gentle reveal as sections scroll into view
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.08 }
);
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));
