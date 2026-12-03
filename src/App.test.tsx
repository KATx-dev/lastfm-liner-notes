import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UsernameEntry } from './components/entry/UsernameEntry';
import { ArtworkTile } from './components/story/ArtworkTile';

describe('UI components', () => {
  it('validates usernames before submitting', () => {
    const onSubmit = vi.fn();
    render(
      <UsernameEntry
        initialYear={2025}
        initialTimezone="UTC"
        loading={false}
        onSubmit={onSubmit}
        onOpenTokenCheck={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/ListenBrainz username/i), {
      target: { value: 'invalid user!!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Open Wrapped Story/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/valid ListenBrainz username/i);
  });

  it('shows the 3-step Last.fm to ListenBrainz import instructions', () => {
    render(
      <UsernameEntry
        initialYear={2025}
        initialTimezone="UTC"
        loading={false}
        onSubmit={vi.fn()}
        onOpenTokenCheck={vi.fn()}
      />,
    );

    expect(screen.getByText(/Import your Last\.fm history free in 3 steps/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ListenBrainz Last\.fm Importer/i })).toHaveAttribute(
      'href',
      'https://listenbrainz.org/settings/import/',
    );
  });

  it('renders a monogram fallback when artwork URL is missing', () => {
    render(<ArtworkTile alt="Broadcast artwork" label="Broadcast" size={64} />);
    expect(screen.getByLabelText('Broadcast artwork')).toHaveTextContent('BR');
  });

  it('displays the 60-second wait notice while loading full scrobble history', () => {
    render(
      <UsernameEntry
        initialYear={2025}
        initialTimezone="UTC"
        loading={true}
        onSubmit={vi.fn()}
        onOpenTokenCheck={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Please wait ~60 seconds/i);
    expect(screen.getByRole('status')).toHaveTextContent(/250 pages/i);
  });
});
