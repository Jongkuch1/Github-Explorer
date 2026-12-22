/* GitHub Profile Explorer: reads public data from the GitHub API and draws a profile. */

const API_BASE_URL = 'https://api.github.com';
const PAGE_SIZE = 20;

// The colours GitHub uses for each language. Anything else falls back to grey.
const LANGUAGE_COLOURS = {
  JavaScript: '#f1e05a', TypeScript: '#3178c6', HTML: '#e34c26', CSS: '#663399', SCSS: '#c6538c', Python: '#3572a5',
  Java: '#b07219', C: '#555555', 'C++': '#f34b7d', 'C#': '#178600', Go: '#00add8', Rust: '#dea584', PHP: '#4f5d95',
  Ruby: '#701516', Swift: '#f05138', Kotlin: '#a97bff', Dart: '#00b4ab', Shell: '#89e051', PowerShell: '#012456',
  'Jupyter Notebook': '#da5b0b', Vue: '#41b883', Svelte: '#ff3e00', R: '#198ce7', Lua: '#000080', Perl: '#0298c3',
  Haskell: '#5e5086', Scala: '#c22d40', Elixir: '#6e4a7e', Clojure: '#db5855', 'Objective-C': '#438eff',
  Dockerfile: '#384d54', Makefile: '#427819', TeX: '#3d6117', PLpgSQL: '#336790', Assembly: '#6e4c13', Astro: '#ff5a03',
  EJS: '#a91e50', OpenSCAD: '#e5cd45', Zig: '#ec915c', Nix: '#7e7eff', 'Vim Script': '#199f4b', MDX: '#fcb32c'
};

const form = document.getElementById('search-form');
const usernameInput = document.getElementById('username-input');
const messageEl = document.getElementById('message');
const resultsEl = document.getElementById('results');
const profileSection = document.getElementById('profile-section');
const languagesSection = document.getElementById('languages-section');
const reposSection = document.getElementById('repos-section');
const themeToggle = document.getElementById('theme-toggle');

const state = { user: null, repos: [], language: null, sort: 'updated', shown: PAGE_SIZE, request: 0 };

/* ---- Small helpers ---- */

/** Makes text safe to place inside HTML. Names, bios and descriptions are written by strangers. */
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Allows web addresses only, so a link can never run code. */
function safeUrl(url) {
  try {
    const parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : '';
  } catch (e) {
    return '';
  }
}

const number = n => Number(n || 0).toLocaleString('en');
const plural = (n, word, many = `${word}s`) => `${number(n)} ${n === 1 ? word : many}`;
const colourOf = language => LANGUAGE_COLOURS[language] || '#8a97a3';

/** Dark or light text, whichever is easier to read on the given colour. */
function textOn(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.19 ? '#15202b' : '#ffffff';
}

function timeAgo(iso) {
  const days = Math.floor((Date.now() - new Date(iso)) / 86400000);
  if (days < 1) return 'Updated today';
  if (days < 30) return `Updated ${plural(days, 'day')} ago`;
  if (days < 365) return `Updated ${plural(Math.floor(days / 30), 'month')} ago`;
  return `Updated ${plural(Math.floor(days / 365), 'year')} ago`;
}

/* ---- Theme ---- */
function showTheme() {
  themeToggle.textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode';
}
themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch (e) { /* the choice lasts until the page closes */ }
  showTheme();
});

/* ---- Fetching ---- */
async function fetchData(url) {
  let response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
  } catch (e) {
    throw new Error('GitHub could not be reached. Check your internet connection and search again.');
  }
  if (response.ok) return response.json();
  if (response.status === 404) throw new Error('There is no GitHub account with that username. Check the spelling and search again.');
  if (response.status === 403 || response.status === 429) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const when = reset ? ` after ${new Date(reset * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ' in an hour';
    throw new Error(`GitHub limits how many searches you can make each hour, and you have reached the limit. Search again${when}.`);
  }
  throw new Error('GitHub had a problem answering. Search again in a moment.');
}

async function searchUser(name, { updateAddress = true } = {}) {
  const username = name.trim().replace(/^@/, '');
  if (!username) {
    usernameInput.focus();
    return;
  }
  usernameInput.value = username;
  const request = ++state.request;
  showMessage(`Looking up ${username}…`);

  try {
    const path = `${API_BASE_URL}/users/${encodeURIComponent(username)}`;
    const [user, repos] = await Promise.all([
      fetchData(path),
      fetchData(`${path}/repos?sort=updated&per_page=100`)
    ]);
    if (request !== state.request) return; // a newer search has started
    Object.assign(state, { user, repos, language: null, sort: 'updated', shown: PAGE_SIZE });
    if (updateAddress) history.pushState(null, '', `?user=${encodeURIComponent(user.login)}`);
    displayResults();
  } catch (error) {
    if (request === state.request) showMessage(error.message);
  }
}

/* ---- Drawing ---- */
function showMessage(text) {
  messageEl.textContent = text;
  messageEl.hidden = false;
  resultsEl.hidden = true;
  document.body.classList.remove('has-results');
}

function showStart() {
  state.request += 1;
  messageEl.hidden = true;
  resultsEl.hidden = true;
  document.body.classList.remove('has-results');
  usernameInput.value = '';
  document.title = 'GitHub Profile Explorer';
}

function displayResults() {
  messageEl.hidden = true;
  resultsEl.hidden = false;
  document.body.classList.add('has-results');
  document.title = `${state.user.name || state.user.login} on GitHub Profile Explorer`;
  displayUserProfile(state.user);
  displayLanguages();
  displayRepos();
  window.scrollTo(0, 0);
  profileSection.querySelector('h2').focus({ preventScroll: true });
}

function displayUserProfile(user) {
  const site = user.blog ? safeUrl(user.blog) : '';
  const facts = [
    `<b>${number(user.followers)}</b> ${user.followers === 1 ? 'follower' : 'followers'}`,
    `<b>${number(user.following)}</b> following`,
    `<b>${number(user.public_repos)}</b> public ${user.public_repos === 1 ? 'project' : 'projects'}`,
    user.location && esc(user.location),
    `Joined in ${new Date(user.created_at).getFullYear()}`,
    site && `<a href="${esc(site)}" target="_blank" rel="noopener nofollow">${esc(user.blog.replace(/^https?:\/\/|\/$/g, ''))}</a>`
  ].filter(Boolean);

  profileSection.innerHTML = `
    <img src="${esc(user.avatar_url)}" alt="" width="208" height="208">
    <div>
      <h2 tabindex="-1">${esc(user.name || user.login)}</h2>
      <a class="handle" href="${esc(user.html_url)}" target="_blank" rel="noopener">@${esc(user.login)} on GitHub</a>
      ${user.bio ? `<p class="bio">${esc(user.bio)}</p>` : ''}
      <ul class="facts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>
    </div>`;
}

function displayLanguages() {
  const counts = new Map();
  // Copies of other people's projects say little about what someone writes, so they are left out here.
  state.repos.filter(repo => !repo.fork && repo.language).forEach(repo => {
    counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
  });
  const languages = [...counts].sort((a, b) => b[1] - a[1]);
  languagesSection.hidden = languages.length === 0;
  languagesSection.innerHTML = `
    <div class="wrap"><h2 id="languages-title">Languages, by number of projects</h2></div>
    <div class="strip${state.language ? ' filtered' : ''}">${languages.map(([language, count]) => `
      <button type="button" data-language="${esc(language)}" aria-pressed="${state.language === language}"
        style="--width: ${Math.floor((count / languages[0][1]) * 10000) / 100}%; --lang: ${colourOf(language)}; --on-lang: ${textOn(colourOf(language))}">
        <strong>${esc(language)}</strong><span>${plural(count, 'project')}</span>
      </button>`).join('')}
    </div>`;
}

function displayRepos() {
  const { repos, user, language, sort, shown } = state;
  if (repos.length === 0) {
    reposSection.innerHTML = `<h2 id="repos-title">No public projects yet</h2>`;
    return;
  }
  const sorters = {
    updated: (a, b) => new Date(b.pushed_at) - new Date(a.pushed_at),
    stars: (a, b) => b.stargazers_count - a.stargazers_count,
    name: (a, b) => a.name.localeCompare(b.name)
  };
  const list = repos.filter(r => !language || (r.language === language && !r.fork)).sort(sorters[sort]);
  const partial = user.public_repos > repos.length ? `Showing the ${repos.length} most recently updated of ${number(user.public_repos)}.` : '';

  reposSection.innerHTML = `
    <div class="repos-head">
      <div>
        <h2 id="repos-title">${language ? `${esc(language)} projects` : 'Projects'}</h2>
        ${partial ? `<p>${partial}</p>` : ''}
        ${language ? '<button type="button" class="plain-btn more" id="clear-language">Show every language</button>' : ''}
      </div>
      <label>Sort by <select id="sort">
        <option value="updated">Last updated</option>
        <option value="stars">Most stars</option>
        <option value="name">Name</option>
      </select></label>
    </div>
    <ul class="repo-list">${list.slice(0, shown).map(repo => `
      <li class="repo">
        <div>
          <h3><a href="${esc(repo.html_url)}" target="_blank" rel="noopener">${esc(repo.name)}</a></h3>
          ${repo.description ? `<p class="repo-about">${esc(repo.description)}</p>` : ''}
        </div>
        <div class="repo-meta">
          ${repo.language ? `<p class="repo-lang" style="--lang: ${colourOf(repo.language)}">${esc(repo.language)}</p>` : ''}
          <p>${timeAgo(repo.pushed_at)}</p>
          ${repo.stargazers_count || repo.forks_count ? `<p>${[repo.stargazers_count && plural(repo.stargazers_count, 'star'), repo.forks_count && plural(repo.forks_count, 'fork')].filter(Boolean).join(', ')}</p>` : ''}
          ${repo.fork ? '<p>Copied from another project</p>' : ''}
        </div>
      </li>`).join('')}
    </ul>
    ${list.length > shown ? `<button type="button" class="plain-btn more" id="show-more">Show ${Math.min(PAGE_SIZE, list.length - shown)} more</button>` : ''}`;
  reposSection.querySelector('#sort').value = sort;
}

/* ---- Events ---- */
form.addEventListener('submit', e => {
  e.preventDefault();
  searchUser(usernameInput.value);
});
form.addEventListener('click', e => {
  const example = e.target.closest('[data-user]');
  if (example) searchUser(example.dataset.user);
});

languagesSection.addEventListener('click', e => {
  const button = e.target.closest('[data-language]');
  if (!button) return;
  const { language } = button.dataset;
  setLanguage(state.language === language ? null : language);
  languagesSection.querySelector(`[data-language="${CSS.escape(language)}"]`).focus({ preventScroll: true });
});

function setLanguage(language) {
  state.language = language;
  state.shown = PAGE_SIZE;
  displayLanguages();
  displayRepos();
}

reposSection.addEventListener('click', e => {
  if (e.target.id === 'clear-language') {
    setLanguage(null);
    reposSection.querySelector('#sort').focus({ preventScroll: true });
  }
  if (e.target.id === 'show-more') {
    const first = state.shown;
    state.shown += PAGE_SIZE;
    displayRepos();
    reposSection.querySelectorAll('.repo h3 a')[first].focus();
  }
});
reposSection.addEventListener('change', e => {
  if (e.target.id !== 'sort') return;
  state.sort = e.target.value;
  displayRepos();
  reposSection.querySelector('#sort').focus({ preventScroll: true });
});

// A profile has its own address (?user=name), so it can be shared and the Back button works.
function openFromAddress() {
  const user = new URLSearchParams(location.search).get('user');
  if (user) searchUser(user, { updateAddress: false });
  else showStart();
}
window.addEventListener('popstate', openFromAddress);

document.getElementById('year').textContent = new Date().getFullYear();
showTheme();
openFromAddress();
