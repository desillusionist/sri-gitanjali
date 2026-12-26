/**
 * Паломнический свиток: светлая редакционная библиотека с шафрановыми акцентами,
 * асимметричной reading rail и поиском как главным действием.
 */

import { useRecordingEdits } from "@/lib/recordingEdits";
import { AppShell } from "@/components/AppShell";
import { SongListItem } from "@/components/SongListItem";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { brandAssets } from "@/data/sources";
import { useSongLibrary } from "@/contexts/SongLibraryContext";
import {
  ALL_AUTHORS_FILTER,
  ALL_CATEGORIES_FILTER,
  ALL_RECORDINGS_FILTER,
  UNLISTED_AUTHOR_FILTER,
  WITH_RECORDINGS_FILTER,
  soundCloudSingers,
  parseRecordingFilter,
  parseLanguageFilter,
  ALL_LANGUAGES_FILTER,
  singerRecordingFilter,
  defaultSongSearchFilters,
  filterSongs,
  getSongAuthors,
  getSongCategories,
  groupSongsByCategory,
  groupSongsByFirstLine,
  hasActiveSongFilters,
  type SongSearchFilters,
} from "@/domain/song";
import { useRecentSearches } from "@/hooks/useRecentSearches";
import { useSecondarySearch } from "@/hooks/useSecondarySearch";
import { availableSecondaryTranslationLanguages, usesStaticSecondaryTranslation } from "@/lib/secondaryTranslations";
import { ArrowUpRight, ArrowDownAZ, BookOpen, ChevronDown, Clock3, DatabaseZap, LibraryBig, Loader2, Search, Sparkles, Trash2, Volume2, X } from "lucide-react";
import { useTranslation } from "@/i18n/LanguageContext";
import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import { Link } from "wouter";
import { SONG_LANGUAGE_ORDER, SONG_LANGUAGES } from "@/lib/songLanguages";
import { usePageMeta } from "@/lib/pageMeta";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Room the filter lists keep free at the screen edges. At the top that is the
 * sticky header, so a list opening upwards never slides under it.
 */
function useListClearance() {
  const [top, setTop] = useState(12);
  useEffect(() => {
    const measure = () => setTop(Math.max(0, document.querySelector(".reading-rail")?.getBoundingClientRect().bottom ?? 0) + 8);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return useMemo(() => ({ top, bottom: 12 }), [top]);
}

const FILTERS_STORAGE_KEY = "kirtan-guide.library-filters";
const LEFT_AT_STORAGE_KEY = "kirtan-guide.library-left-at";
/** Away from the library longer than this, it opens with no search or filters. */
const FILTERS_FORGOTTEN_AFTER_MS = 3 * 60 * 1000;

function noteLibraryLeft() {
  try {
    window.sessionStorage.setItem(LEFT_AT_STORAGE_KEY, String(Date.now()));
  } catch {
    // Storage blocked: the filters are kept.
  }
}

/** Whether the reader has been away from the library long enough for its filters to be forgotten. */
function libraryFiltersForgotten(): boolean {
  try {
    const leftAt = Number(window.sessionStorage.getItem(LEFT_AT_STORAGE_KEY));
    return leftAt > 0 && Date.now() - leftAt > FILTERS_FORGOTTEN_AFTER_MS;
  } catch {
    return false;
  }
}
const FILTER_PARAMETERS = ["q", "author", "category", "recording", "language"];

/** Filters named in the address win; otherwise the ones left behind when the reader opened a song. */
function initialLibraryFilters(): SongSearchFilters {
  const parameters = new URLSearchParams(window.location.search);
  if (FILTER_PARAMETERS.some((name) => parameters.has(name))) {
    return {
      query: parameters.get("q") ?? defaultSongSearchFilters.query,
      author: parameters.get("author") ?? defaultSongSearchFilters.author,
      category: parameters.get("category") ?? defaultSongSearchFilters.category,
      recording: parseRecordingFilter(parameters.get("recording")),
      language: parseLanguageFilter(parameters.get("language")),
    };
  }
  if (libraryFiltersForgotten()) {
    storeLibraryFilters(defaultSongSearchFilters);
    return defaultSongSearchFilters;
  }
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(FILTERS_STORAGE_KEY) ?? "null") as Partial<Record<keyof SongSearchFilters, unknown>> | null;
    if (!stored) return defaultSongSearchFilters;
    const text = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);
    return {
      query: text(stored.query, defaultSongSearchFilters.query),
      author: text(stored.author, defaultSongSearchFilters.author),
      category: text(stored.category, defaultSongSearchFilters.category),
      recording: parseRecordingFilter(typeof stored.recording === "string" ? stored.recording : null),
      language: parseLanguageFilter(typeof stored.language === "string" ? stored.language : null),
    };
  } catch {
    return defaultSongSearchFilters;
  }
}

function storeLibraryFilters(filters: SongSearchFilters) {
  try {
    if (hasActiveSongFilters(filters)) window.sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
    else window.sessionStorage.removeItem(FILTERS_STORAGE_KEY);
  } catch {
    // Storage blocked: the library starts unfiltered next time.
  }
}

function LibraryHome() {
  const listClearance = useListClearance();
  const { songs, status, error, reload } = useSongLibrary();
  const { copy } = useTranslation();
  usePageMeta(null);
  const [filters, setFilters] = useState(initialLibraryFilters);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Set<string>>(() => new Set());
  const [libraryView, setLibraryView] = useState<"library" | "index">("library");
  const { recentSearches, rememberSearch, clearRecentSearches } = useRecentSearches();

  const secondarySearch = useSecondarySearch();
  const searchableSecondaryLanguages = useMemo(() => availableSecondaryTranslationLanguages.filter((language) => usesStaticSecondaryTranslation(language.code)), []);
  const secondarySearchLanguage = searchableSecondaryLanguages.find((language) => language.code === secondarySearch.language) ?? null;
  const recordingEditsInForce = useRecordingEdits();
  const filteredSongs = useMemo(() => filterSongs(songs, filters, secondarySearch.lookup), [filters, songs, secondarySearch.lookup, recordingEditsInForce]);
  const authors = useMemo(() => getSongAuthors(songs), [songs]);
  const availableCategories = useMemo(() => getSongCategories(songs), [songs]);
  const hasUnlistedAuthors = useMemo(() => songs.some((song) => !song.poet?.trim()), [songs]);
  const filtersActive = hasActiveSongFilters(filters);

  const categories = useMemo(() => groupSongsByCategory(filteredSongs), [filteredSongs]);
  const initialIndex = useMemo(() => groupSongsByFirstLine(filteredSongs), [filteredSongs]);
  const indexJumpLetters = useMemo(() => {
    const alphabet = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index));
    const additionalLetters = initialIndex.map((group) => group.letter).filter((letter) => !alphabet.includes(letter));
    return [...alphabet, ...additionalLetters];
  }, [initialIndex]);
  const indexedLetters = useMemo(() => new Set(initialIndex.map((group) => group.letter)), [initialIndex]);
  useEffect(() => {
    const nextFilters = initialLibraryFilters();

    setFilters((current) => (
      current.query === nextFilters.query && current.author === nextFilters.author && current.category === nextFilters.category && current.recording === nextFilters.recording && current.language === nextFilters.language
        ? current
        : nextFilters
    ));

    const targetId = window.location.hash.slice(1);
    if (targetId.startsWith("index-letter-")) setLibraryView("index");
    if (targetId && (targetId === "search" || status === "ready")) {
      window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [status]);

  useEffect(() => {
    const syncIndexViewFromHash = () => {
      if (window.location.hash.startsWith("#index-letter-")) setLibraryView("index");
    };

    syncIndexViewFromHash();
    window.addEventListener("hashchange", syncIndexViewFromHash);
    return () => window.removeEventListener("hashchange", syncIndexViewFromHash);
  }, []);

  useEffect(() => storeLibraryFilters(filters), [filters]);

  // Leaving the library (another page, or the app put away) starts the clock; coming back after
  // FILTERS_FORGOTTEN_AFTER_MS clears the search and filters.
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(LEFT_AT_STORAGE_KEY);
    } catch {
      // Storage blocked.
    }
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return noteLibraryLeft();
      if (libraryFiltersForgotten()) setFilters(defaultSongSearchFilters);
      try {
        window.sessionStorage.removeItem(LEFT_AT_STORAGE_KEY);
      } catch {
        // Storage blocked.
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      noteLibraryLeft();
    };
  }, []);

  // A sideways swipe over the list switches views: left to the A–Z index, right back to the library.
  const viewSwipeRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const startViewSwipe = (event: TouchEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    // Not from a field, or from something that scrolls sideways itself.
    const scrollsSideways = (element: HTMLElement | null): boolean => {
      for (let node = element; node && node !== event.currentTarget; node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(node).overflowX)) return true;
      }
      return false;
    };
    viewSwipeRef.current = event.touches.length === 1 && !target.closest("input, textarea, select, [contenteditable='true']") && !scrollsSideways(target)
      ? { x: event.touches[0].clientX, y: event.touches[0].clientY, at: Date.now() }
      : null;
  };
  const endViewSwipe = (event: TouchEvent<HTMLDivElement>) => {
    const start = viewSwipeRef.current;
    viewSwipeRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - start.at > 800) return;
    const next = dx < 0 ? "index" : "library";
    if (next === libraryView) return;
    setLibraryView(next);
    // Show the top of the new view when the old one was scrolled past it.
    const heading = document.getElementById("library-heading");
    if (heading && heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ block: "start" });
  };

  const updateFilters = (patch: Partial<typeof filters>) => setFilters((current) => ({ ...current, ...patch }));
  const clearFilters = () => setFilters(defaultSongSearchFilters);
  const handleSearchBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    rememberSearch(filters.query);
    setIsSearchFocused(false);
  };
  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") rememberSearch(filters.query);
  };
  /** The count badge leads to the first song found, or to the "nothing found" note. */
  const scrollToFirstResult = (event: MouseEvent<HTMLButtonElement>) => {
    const target = document.querySelector<HTMLElement>("#library .song-row, #library .empty-search");
    if (!target) return;
    // Leaving the field puts the phone keyboard away and closes the recent searches.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // From the keyboard, focus goes along to the result.
    if (event.detail === 0) target.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
    // Once the recent searches have closed, so the list is where it will stay.
    window.requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const applyRecentSearch = (query: string) => {
    updateFilters({ query });
    rememberSearch(query);
    setIsSearchFocused(false);
  };
  const toggleCategoryExpansion = (categoryId: string) => {
    setExpandedCategoryIds((current) => {
      const next = new Set(current);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  return (
    <div className="library-page">
      <header className="library-header" style={{ paddingBottom: "0px" }}>
        <div className="header-copy">
          <p className="eyebrow" style={{ width: "min(340px, 100%)", fontSize: "13px", paddingBottom: "18px" }}>{copy.library.eyebrow}</p>
          <h1>{copy.library.title}<br /><em>{copy.library.titleEmphasis}</em></h1>
          <p className="header-lede">{copy.library.lede}</p>
        </div>
        <div className="hero-art" role="img" aria-label={copy.library.heroAlt}>
          <img
            src={brandAssets.libraryHero}
            srcSet={`${brandAssets.libraryHeroSmall} 720w, ${brandAssets.libraryHero} 992w`}
            sizes="(max-width: 760px) 92vw, 46vw"
            width={992}
            height={1071}
            fetchPriority="high"
            decoding="async"
            alt=""
          />
        </div>
      </header>

      <section className="search-deck" id="search" aria-labelledby="search-heading">
        <div className="search-deck-title">
          <h2 id="search-heading">{copy.library.searchTitle}</h2>
        </div>
        <div className="library-search-stack" onFocusCapture={() => setIsSearchFocused(true)} onBlurCapture={handleSearchBlur}>
          <label className="library-search">
            <Search size={20} aria-hidden="true" />
            <input
              value={filters.query}
              onChange={(event) => updateFilters({ query: event.target.value })}
              onKeyDown={handleSearchKeyDown}
              placeholder={secondarySearchLanguage ? copy.library.searchPlaceholderWithLanguage.replace("{language}", secondarySearchLanguage.label) : copy.library.searchPlaceholder}
              aria-label={copy.library.searchLabel}
            />
            {filtersActive && (
              <button type="button" className="search-count" onClick={scrollToFirstResult} aria-label={copy.library.showFirstResult.replace("{count}", String(filteredSongs.length))} title={copy.library.showFirstResult.replace("{count}", String(filteredSongs.length))}>
                {filteredSongs.length}
              </button>
            )}
            {filtersActive && (
              <button type="button" className="search-reset" onClick={clearFilters} aria-label={copy.library.resetSearch} title={copy.library.resetSearch}>
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </label>

          {isSearchFocused && recentSearches.length > 0 ? (
            <section className="recent-searches" aria-label={copy.library.recentSearches}>
              <div className="recent-searches-heading">
                <span><Clock3 size={14} aria-hidden="true" />{copy.library.recentSearches}</span>
                <button
                  className="clear-history-button"
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    clearRecentSearches();
                    setIsSearchFocused(false);
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" />{copy.library.clearSearchHistory}
                </button>
              </div>
              <div className="recent-searches-list">
                {recentSearches.map((query) => (
                  <button
                    className="recent-search-chip"
                    type="button"
                    key={query}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applyRecentSearch(query)}
                    aria-label={copy.library.applyRecentSearch.replace("{query}", query)}
                  >
                    <Search size={13} aria-hidden="true" />
                    <span>{query}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
        <div className="filter-controls" role="group" aria-label={copy.library.filtersLabel}>
          <label className="filter-field">
            <span>{copy.library.filterAuthor}</span>
            <Select value={filters.author} onValueChange={(author) => updateFilters({ author })}>
              <SelectTrigger className="filter-select w-full" aria-label={copy.library.filterAuthor}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="filter-select-content" collisionPadding={listClearance}>
                <SelectItem value={ALL_AUTHORS_FILTER}>{copy.library.allAuthors}</SelectItem>
                {hasUnlistedAuthors && <SelectItem value={UNLISTED_AUTHOR_FILTER}>{copy.library.unlistedAuthor}</SelectItem>}
                {authors.map((author) => <SelectItem value={author} key={author}>{author}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="filter-field">
            <span>{copy.library.filterCategory}</span>
            <Select value={filters.category} onValueChange={(category) => updateFilters({ category })}>
              <SelectTrigger className="filter-select w-full" aria-label={copy.library.filterCategory}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="filter-select-content" collisionPadding={listClearance}>
                <SelectItem value={ALL_CATEGORIES_FILTER}>{copy.library.allCategories}</SelectItem>
                {availableCategories.map((category) => <SelectItem value={category} key={category}>{category}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="filter-field">
            <span>{copy.library.filterRecording}</span>
            <Select value={filters.recording} onValueChange={(recording) => updateFilters({ recording: parseRecordingFilter(recording) })}>
              <SelectTrigger className="filter-select w-full" aria-label={copy.library.filterRecording}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="filter-select-content" collisionPadding={listClearance}>
                <SelectItem value={ALL_RECORDINGS_FILTER}>{copy.library.allRecordings}</SelectItem>
                <SelectItem value={WITH_RECORDINGS_FILTER}><span className="recording-filter-option"><Volume2 size={14} aria-hidden="true" />{copy.library.withRecordings}</span></SelectItem>
                {soundCloudSingers().map((singer) => <SelectItem value={singerRecordingFilter(singer.id)} key={singer.id}><span className="recording-filter-option"><Volume2 size={14} aria-hidden="true" />{copy.library.recordingsBySinger.replace("{singer}", singer.name)}</span></SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="filter-field">
            <span>{copy.library.filterSearchLanguage}</span>
            <Select value={secondarySearch.language ?? "en"} onValueChange={(code) => secondarySearch.setLanguage(searchableSecondaryLanguages.find((language) => language.code === code)?.code ?? null)}>
              <SelectTrigger className="filter-select w-full" aria-label={copy.library.filterSearchLanguage}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="filter-select-content" collisionPadding={listClearance}>
                <SelectItem value="en">{copy.library.searchEnglishOnly}</SelectItem>
                {searchableSecondaryLanguages.map((language) => (
                  <SelectItem value={language.code} key={language.code}>
                    <span className="language-filter-option">{copy.library.searchAlsoIn.replace("{language}", language.label)}<span lang={language.lang}>{language.name}</span></span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="filter-field">
            <span>{copy.library.filterLanguage}</span>
            <Select value={filters.language} onValueChange={(language) => updateFilters({ language })}>
              <SelectTrigger className="filter-select w-full" aria-label={copy.library.filterLanguage}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="filter-select-content" collisionPadding={listClearance}>
                <SelectItem value={ALL_LANGUAGES_FILTER}>{copy.library.allLanguages}</SelectItem>
                {SONG_LANGUAGE_ORDER.map((language) => (
                  <SelectItem value={language} key={language}>
                    <span className="language-filter-option">{SONG_LANGUAGES[language].english}<span lang={SONG_LANGUAGES[language].lang}>{SONG_LANGUAGES[language].native}</span></span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
        <div className="filter-summary" aria-live="polite">
          <p><strong>{filteredSongs.length}</strong> {copy.library.matchingSongs}</p>
          {filtersActive ? (
            <>
              <span>{copy.library.filtersApplied}</span>
              <button className="clear-filters-button" type="button" onClick={clearFilters}>{copy.library.clearAllFilters} <X size={14} /></button>
            </>
          ) : <span>{copy.library.searchStatusIdle}</span>}
        </div>
        <p className="search-note">{filtersActive ? copy.library.searchActiveNote : copy.library.searchIdleNote}</p>
      </section>

      {status === "loading" || status === "idle" ? (
        <section className="data-loading" aria-live="polite">
          <Loader2 className="loading-orbit" size={22} />
          <div><span className="eyebrow">{copy.library.loadingEyebrow}</span><p>{copy.library.loadingText}</p></div>
        </section>
      ) : null}

      {status === "error" ? (
        <section className="data-error" role="alert">
          <span className="eyebrow">{copy.library.errorEyebrow}</span>
          <p>{error}</p>
          <button className="text-action" type="button" onClick={reload}>{copy.library.retry} <ArrowUpRight size={16} /></button>
        </section>
      ) : null}

      {status === "ready" ? (
        <>
          <Tabs value={libraryView} onValueChange={(value) => setLibraryView(value as "library" | "index")} className="library-content" id="library" onTouchStart={startViewSwipe} onTouchEnd={endViewSwipe} onTouchCancel={() => { viewSwipeRef.current = null; }}>
            <div className="section-heading">
              <div>
                <span className="eyebrow">{libraryView === "index" ? copy.library.indexEyebrow : copy.library.structureEyebrow}</span>
                <h2 id="library-heading">{libraryView === "index" ? copy.library.indexHeading : filtersActive ? copy.library.resultsHeading.replace("{count}", String(filteredSongs.length)) : copy.library.sectionsHeading}</h2>
              </div>
              <div className="library-view-controls">
                <p>{libraryView === "index" ? copy.library.indexDetail : filtersActive ? copy.library.filterResultsDetail : copy.library.sectionsDetail}</p>
                <TabsList className="library-view-tabs-list" aria-label={copy.library.viewLabel}>
                  <TabsTrigger value="library" className="library-view-tabs-trigger"><LibraryBig size={15} aria-hidden="true" />{copy.library.libraryView}</TabsTrigger>
                  <TabsTrigger value="index" className="library-view-tabs-trigger"><ArrowDownAZ size={15} aria-hidden="true" />{copy.library.indexView}</TabsTrigger>
                </TabsList>
              </div>
            </div>
            {filteredSongs.length ? (
              <>
                <TabsContent value="library" className="library-view-panel">
                  <div className="category-list">
                    {categories.map((category, categoryIndex) => (
                      (() => {
                        const canExpand = !filtersActive && category.songs.length > 4;
                        const isExpanded = expandedCategoryIds.has(category.id);
                        const visibleSongs = canExpand && !isExpanded ? category.songs.slice(0, 4) : category.songs;
                        const songListId = `category-songs-${category.id}`;

                        return (
                          <section className="category-block" key={category.id} style={{ "--entry-index": categoryIndex } as React.CSSProperties}>
                            <header className="category-heading">
                              <span className="category-index">{String(categoryIndex + 1).padStart(2, "0")}</span>
                              <h3>{category.name}</h3>
                              {canExpand ? (
                                <button
                                  className="category-count-control"
                                  type="button"
                                  aria-controls={songListId}
                                  aria-expanded={isExpanded}
                                  aria-label={(isExpanded ? copy.library.collapseCategory : copy.library.expandCategory)
                                    .replace("{category}", category.name)
                                    .replace("{count}", String(category.songs.length))}
                                  onClick={() => toggleCategoryExpansion(category.id)}
                                >
                                  <span>{category.songs.length} {copy.library.songCount}</span>
                                  <ChevronDown className="category-count-chevron" size={15} aria-hidden="true" />
                                </button>
                              ) : <span className="category-song-count">{category.songs.length} {copy.library.songCount}</span>}
                            </header>
                            <div className="song-list" id={songListId}>
                              {visibleSongs.map((song) => <SongListItem song={song} query={filters.query} secondary={secondarySearch.lookup} secondaryLanguage={secondarySearchLanguage} key={song.id} />)}
                            </div>
                            {canExpand && (
                              <button
                                className="category-expand-toggle"
                                type="button"
                                aria-controls={songListId}
                                aria-expanded={isExpanded}
                                aria-label={(isExpanded ? copy.library.collapseCategory : copy.library.expandCategory)
                                  .replace("{category}", category.name)
                                  .replace("{count}", String(category.songs.length))}
                                onClick={() => toggleCategoryExpansion(category.id)}
                              >
                                <ChevronDown size={26} strokeWidth={2.4} aria-hidden="true" />
                              </button>
                            )}
                          </section>
                        );
                      })()
                    ))}
                  </div>
                </TabsContent>
                <TabsContent value="index" className="library-view-panel">
                  <div className="alphabetical-index">
                    <nav className="index-jump-nav" aria-label={copy.library.indexJumpLabel}>
                      <span className="index-jump-label" aria-hidden="true">A–Z</span>
                      <div className="index-jump-letters">
                        {indexJumpLetters.map((letter) => {
                          const isAvailable = indexedLetters.has(letter);
                          const unavailableLabel = copy.library.indexLetterUnavailable.replace("{letter}", letter);

                          return isAvailable ? (
                            <a
                              className="index-jump-link"
                              href={`#index-letter-${letter}`}
                              key={letter}
                              aria-label={copy.library.indexJumpToLetter.replace("{letter}", letter)}
                            >
                              {letter}
                            </a>
                          ) : (
                            <span className="index-jump-link is-unavailable" key={letter} aria-label={unavailableLabel} title={unavailableLabel}>
                              {letter}
                            </span>
                          );
                        })}
                      </div>
                    </nav>
                    {initialIndex.map((group, groupIndex) => (
                      <section className="index-letter-group" id={`index-letter-${group.letter}`} key={group.letter} style={{ "--entry-index": groupIndex } as React.CSSProperties}>
                        <header className="index-letter-heading">
                          <span aria-hidden="true">{group.letter}</span>
                          <p>{copy.library.indexGroupCount.replace("{count}", String(group.songs.length))}</p>
                        </header>
                        <div className="song-list index-song-list">
                          {group.songs.map((song) => <SongListItem song={song} query={filters.query} secondary={secondarySearch.lookup} secondaryLanguage={secondarySearchLanguage} variant="opening-line" key={song.id} />)}
                        </div>
                      </section>
                    ))}
                  </div>
                </TabsContent>
              </>
            ) : (
              <section className="empty-search">
                <span className="eyebrow">{copy.library.noMatchesEyebrow}</span>
                <h2>{copy.library.noMatchesTitle}</h2>
                <button type="button" className="text-action" onClick={clearFilters}>{copy.library.clearAllFilters} <ArrowUpRight size={16} /></button>
              </section>
            )}
          </Tabs>

          <section className="library-metrics" aria-label={copy.library.libraryTrustLabel}>
            <div className="library-metrics-intro">
              <span className="eyebrow">{copy.library.metricsEyebrow}</span>
              <p>{copy.library.metricsNote}</p>
            </div>
            <div className="metric-card metric-primary">
              <DatabaseZap size={19} />
              <p><strong>{songs.length}</strong><span>{copy.library.metricSongs}</span></p>
            </div>
            <div className="metric-card">
              <BookOpen size={19} />
              <p><strong>{groupSongsByCategory(songs).length}</strong><span>{copy.library.metricSections}</span></p>
            </div>
            <div className="metric-card metric-return">
              <Sparkles size={19} />
              <p><strong>∞</strong><span>{copy.library.metricReturn}</span></p>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

export default function Home() {
  return <AppShell><LibraryHome /></AppShell>;
}
