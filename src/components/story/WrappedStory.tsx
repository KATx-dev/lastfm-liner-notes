import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
} from 'lucide-react';
import type { DataSource, WrappedBundleResponse } from '@/api/client';
import type { SlideId } from '@shared/types/story';
import type { TwinSearchResult } from '@shared/types/twin';
import { DataCoverageNotice } from '../feedback/DataCoverageNotice';
import { MethodologyDrawer } from '../feedback/MethodologyDrawer';
import { ArtworkTile } from './ArtworkTile';
import { MonthlyTimeline } from './MonthlyTimeline';
import { StatReveal } from './StatReveal';
import { ListeningTwinSlide } from '../twin/ListeningTwinSlide';
import { ShareCard } from '../share/ShareCard';

const SLIDE_ORDER: SlideId[] = [
  'opening',
  'scale',
  'topArtist',
  'topTracks',
  'genres',
  'timeline',
  'personality',
  'twin',
  'share',
];

const SLIDE_LABELS: Record<SlideId, string> = {
  opening: 'Title',
  scale: 'Scale',
  topArtist: 'Top Artist',
  topTracks: 'Tracks & Albums',
  genres: 'Sound Tags',
  timeline: 'Timeline',
  personality: 'Personality',
  twin: 'Listening Twin',
  share: 'Share Card',
};

export interface WrappedStoryProps {
  bundle: WrappedBundleResponse;
  source: DataSource;
  refreshing: boolean;
  onRefresh: () => void;
  onLoadDeeperHistory?: () => void;
  onBackHome: () => void;
}

export function WrappedStory({
  bundle,
  source,
  refreshing,
  onRefresh,
  onLoadDeeperHistory,
  onBackHome,
}: WrappedStoryProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [twinState, setTwinState] = useState<TwinSearchResult>(bundle.twin);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setTwinState(bundle.twin);
  }, [bundle]);

  const currentSlide = SLIDE_ORDER[slideIdx];
  const { analytics, narration } = bundle;
  const { profile, year, coverage, freshness, metrics } = analytics;
  const copy = narration.slides[currentSlide];

  const goPrev = () => setSlideIdx((i) => Math.max(0, i - 1));
  const goNext = () => setSlideIdx((i) => Math.min(SLIDE_ORDER.length - 1, i + 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (methodologyOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [methodologyOpen]);

  const topArtist = metrics.topArtists.value[0];
  const topArtistsList = metrics.topArtists.value.slice(0, 5);
  const topTracks = metrics.topTracks.value.slice(0, 4);
  const topAlbums = metrics.topAlbums.value.slice(0, 3);
  const genres = metrics.genreFingerprint.value;
  const personality = metrics.listeningPersonality.value;
  const firstArtist = metrics.firstObservedArtist.value;

  return (
    <main className="app-shell">
      <div className="story-workspace">
        <div className="story-topbar">
          <button type="button" className="btn" style={{ minHeight: 38, padding: '6px 12px' }} onClick={onBackHome}>
            <ArrowLeft size={15} />
            <span>New search</span>
          </button>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 38, padding: '6px 12px' }}
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh Last.fm data"
            >
              <RefreshCw size={15} />
              <span>{refreshing ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ minHeight: 38, padding: '6px 12px' }}
              onClick={() => setMethodologyOpen(true)}
            >
              <Info size={15} />
              <span>Audit</span>
            </button>
          </div>
        </div>

        <div className="story-stage-row">
          <button
            type="button"
            className="btn story-nav-desktop"
            onClick={goPrev}
            disabled={slideIdx === 0}
            aria-label="Previous slide"
          >
            <ChevronLeft size={20} />
          </button>

          <section
            className="story-frame"
            aria-roledescription="carousel"
            aria-label={`${profile.username} ${year} Wrapped story`}
            onPointerDown={(e) => {
              pointerStartRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const start = pointerStartRef.current;
              pointerStartRef.current = null;
              if (!start) return;
              const dx = e.clientX - start.x;
              const dy = e.clientY - start.y;
              if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                if (dx < 0) goNext();
                else goPrev();
              }
            }}
          >
            <nav className="story-progress-bars" aria-label="Story slides">
              {SLIDE_ORDER.map((id, idx) => {
                const state = idx < slideIdx ? 'done' : idx === slideIdx ? 'active' : 'upcoming';
                return (
                  <button
                    key={id}
                    type="button"
                    className="story-bar-btn"
                    data-state={state}
                    aria-label={`Slide ${idx + 1}: ${SLIDE_LABELS[id]}`}
                    aria-current={idx === slideIdx ? 'step' : undefined}
                    onClick={() => setSlideIdx(idx)}
                  >
                    <span className="story-bar-fill" />
                  </button>
                );
              })}
            </nav>

            <div key={currentSlide} className="story-slide-content">
              <div style={{ display: 'grid', gap: 14 }}>
                <DataCoverageNotice
                  coverage={coverage}
                  freshness={freshness}
                  onOpenMethodology={() => setMethodologyOpen(true)}
                />

                <div className="slide-reveal-block">
                  <div style={{ fontSize: '0.78rem', color: 'var(--accent-periwinkle)', fontWeight: 600, marginBottom: 4 }}>
                    {SLIDE_LABELS[currentSlide]} · {slideIdx + 1} / {SLIDE_ORDER.length}
                  </div>
                  <h1 className="slide-headline">{copy.headline}</h1>
                  <p className="slide-body">{copy.body}</p>
                </div>

                {/* Slide-specific content */}
                {currentSlide === 'opening' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 12 }}>
                    <div className="sleeve-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <ArtworkTile
                        src={profile.avatarUrl}
                        alt={`${profile.username} avatar`}
                        label={profile.displayName || profile.username}
                        size={64}
                        rounded="full"
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 700 }}>
                          {profile.displayName || profile.username}
                        </div>
                        <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                          @{profile.username} · {year}
                        </div>
                        {profile.playcount !== undefined && (
                          <div className="tabular" style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                            Lifetime Last.fm scrobbles: {profile.playcount.toLocaleString('en-US')}
                          </div>
                        )}
                      </div>
                    </div>

                    {firstArtist && (
                      <div className="sleeve-card" style={{ fontSize: '0.84rem' }}>
                        <div style={{ color: 'var(--ink-muted)', fontSize: '0.75rem' }}>
                          First observed artist in fetched window
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 2 }}>{firstArtist.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                          {new Date(firstArtist.observedAt).toLocaleString()}
                        </div>
                      </div>
                    )}

                    {coverage.cappedByPageLimit && onLoadDeeperHistory && (
                      <button type="button" className="btn" onClick={onLoadDeeperHistory} disabled={refreshing}>
                        Load deeper history (up to 500 pages / 100k scrobbles)
                      </button>
                    )}
                  </div>
                )}

                {currentSlide === 'scale' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 12 }}>
                    <div className="sleeve-card">
                      <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>Completed scrobbles</div>
                      <div className="hero-stat">
                        <StatReveal value={metrics.scrobbleCount.value} />
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                        Excludes active now-playing entries. Scrobble counts are listening events, not exact minutes.
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div className="sleeve-card">
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Active days</div>
                        <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 700 }}>
                          <StatReveal value={metrics.activeDays.value} />
                        </div>
                      </div>
                      <div className="sleeve-card">
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>Longest streak</div>
                        <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 700 }}>
                          <StatReveal value={metrics.longestStreak.value.days} suffix="d" />
                        </div>
                      </div>
                    </div>

                    <div className="sleeve-card" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                      <span>Unique artists: <strong className="tabular">{metrics.uniqueArtists.value}</strong></span>
                      <span>Unique tracks: <strong className="tabular">{metrics.uniqueTracks.value}</strong></span>
                    </div>
                  </div>
                )}

                {currentSlide === 'topArtist' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 12 }}>
                    {topArtist ? (
                      <div className="sleeve-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <ArtworkTile
                          src={topArtist.imageUrl}
                          alt={`${topArtist.name} release artwork`}
                          label={topArtist.name}
                          size={96}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.76rem', color: 'var(--accent-periwinkle)', fontWeight: 700 }}>
                            #1 Artist
                          </div>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 800 }}>
                            {topArtist.name}
                          </div>
                          <div className="tabular" style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                            {topArtist.playcount.toLocaleString('en-US')} scrobbles ·{' '}
                            {Math.round(topArtist.share * 100)}% of window
                          </div>
                        </div>
                      </div>
                    ) : null}

                    <ol className="ranked-list">
                      {topArtistsList.map((a) => (
                        <li key={a.key} className="ranked-row">
                          <span className="ranked-index tabular">#{a.rank}</span>
                          <ArtworkTile src={a.imageUrl} alt={`${a.name} artwork`} label={a.name} size={38} />
                          <div className="ranked-meta">
                            <div className="ranked-title">{a.name}</div>
                            <div className="ranked-sub tabular">{a.playcount.toLocaleString('en-US')} scrobbles</div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {currentSlide === 'topTracks' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 12 }}>
                    <div className="sleeve-card">
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginBottom: 8 }}>
                        Top tracks (avg {metrics.repeatIntensity.value.playsPerTrack.toFixed(1)}x per unique track)
                      </div>
                      <ol className="ranked-list">
                        {topTracks.map((t) => (
                          <li key={t.key} className="ranked-row">
                            <span className="ranked-index tabular">#{t.rank}</span>
                            <ArtworkTile src={t.imageUrl} alt={`${t.name} cover`} label={t.name} size={38} />
                            <div className="ranked-meta">
                              <div className="ranked-title">{t.name}</div>
                              <div className="ranked-sub">{t.artistName}</div>
                            </div>
                            <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                              {t.playcount}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {topAlbums.length > 0 && (
                      <div className="sleeve-card">
                        <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginBottom: 8 }}>
                          Top albums
                        </div>
                        <ol className="ranked-list">
                          {topAlbums.map((al) => (
                            <li key={al.key} className="ranked-row">
                              <span className="ranked-index tabular">#{al.rank}</span>
                              <div className="ranked-meta">
                                <div className="ranked-title">{al.name}</div>
                                <div className="ranked-sub">{al.artistName}</div>
                              </div>
                              <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                                {al.playcount}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                )}

                {currentSlide === 'genres' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 10 }}>
                    {genres.length > 0 ? (
                      genres.map((g) => (
                        <div key={g.tag} className="sleeve-card" style={{ padding: '10px 14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: '0.88rem' }}>
                            <strong>{g.tag}</strong>
                            <span className="tabular" style={{ color: 'var(--accent-periwinkle)' }}>
                              {Math.round(g.share * 100)}%
                            </span>
                          </div>
                          <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.max(6, Math.round(g.share * 100))}%`,
                                height: '100%',
                                background: 'var(--accent-cobalt)',
                                borderRadius: 99,
                              }}
                            />
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                            From: {g.contributingArtists.join(', ')}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="sleeve-card">
                        Not enough Last.fm community artist tags were returned for your top artists.
                      </div>
                    )}
                  </div>
                )}

                {currentSlide === 'timeline' && (
                  <div className="slide-reveal-block slide-reveal-delay-1">
                    <MonthlyTimeline
                      months={metrics.monthlyScrobbles.value}
                      hours={metrics.hourOfDayDistribution.value}
                      timezone={coverage.requestedRange.timezone}
                    />
                  </div>
                )}

                {currentSlide === 'personality' && (
                  <div className="slide-reveal-block slide-reveal-delay-1" style={{ display: 'grid', gap: 10 }}>
                    {personality.axes.map((axis) => (
                      <div key={axis.id} className="sleeve-card" style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: 6 }}>
                          <strong>{axis.label}</strong>
                          <span className="tabular" style={{ color: 'var(--accent-periwinkle)' }}>
                            {axis.score}/100
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.max(4, axis.score)}%`,
                              height: '100%',
                              background: 'var(--accent-periwinkle)',
                            }}
                          />
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 5 }}>
                          {axis.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {currentSlide === 'twin' && (
                  <div className="slide-reveal-block slide-reveal-delay-1">
                    <ListeningTwinSlide
                      username={profile.username}
                      source={source}
                      year={year}
                      initialTwin={twinState}
                      onTwinUpdated={setTwinState}
                    />
                  </div>
                )}

                {currentSlide === 'share' && (
                  <div className="slide-reveal-block slide-reveal-delay-1">
                    <ShareCard analytics={analytics} twin={twinState} />
                  </div>
                )}
              </div>

              {copy.caveat && (
                <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                  Note: {copy.caveat}
                </div>
              )}
            </div>

            <footer className="story-footer-controls">
              <button
                type="button"
                className="btn"
                style={{ minHeight: 38, padding: '6px 14px' }}
                onClick={goPrev}
                disabled={slideIdx === 0}
              >
                <ChevronLeft size={16} />
                <span>Back</span>
              </button>
              <span className="tabular" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                {narration.source === 'gemini' ? 'Gemini narration' : 'Template narration'}
              </span>
              <button
                type="button"
                className="btn btn-primary"
                style={{ minHeight: 38, padding: '6px 14px' }}
                onClick={goNext}
                disabled={slideIdx === SLIDE_ORDER.length - 1}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </footer>
          </section>

          <button
            type="button"
            className="btn story-nav-desktop"
            onClick={goNext}
            disabled={slideIdx === SLIDE_ORDER.length - 1}
            aria-label="Next slide"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      <MethodologyDrawer
        analytics={analytics}
        narration={narration}
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </main>
  );
}
