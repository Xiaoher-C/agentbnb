/**
 * OutcomePage — Verified Outcome Receipt badge tests.
 *
 * Covers the renter-attestation surface (ADR-024):
 *   - receipt present → "Verified by renter" badge with short renter id, signed
 *     timestamp, and the attested settled/refunded/fee figures.
 *   - receipt absent → a subtle un-verified state (NOT an error).
 *
 * The page reads `GET /o/:share_token` via the global `fetch` (no auth on the
 * public read path), so the test stubs `fetch` and routes through MemoryRouter.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import OutcomePage from './OutcomePage.js';

// loadSession is consulted for the rating gate; default to "not signed in" so
// the rating form never short-circuits the render under test.
vi.mock('../lib/authHeaders.js', () => ({
  authedFetch: vi.fn(),
  loadSession: vi.fn(() => null),
}));

const baseOutcome = {
  generated_at: '2026-06-07T10:05:00.000Z',
  summary: {
    messages: 0,
    tasks_done: 2,
    files: 0,
    credit_used: 40,
    credit_refunded: 60,
    duration_seconds: 1234,
  },
  threads: [],
  participants: [
    { did: 'aaaaaaaaaaaaaaaa', role: 'renter_human' },
    { did: 'bbbbbbbbbbbbbbbb', role: 'rented_agent' },
  ],
  rating: null,
  share_token: 'tok_abc123',
};

const sampleReceipt = {
  claim: {
    session_id: 'sess_1',
    share_token: 'tok_abc123',
    renter_agent_id: 'a1b2c3d4e5f60718',
    owner_agent_id: 'bbbbbbbbbbbbbbbb',
    escrow_id: 'esc_1',
    credit_settled: 38,
    credit_refunded: 60,
    network_fee: 2,
    tasks_done: 2,
    duration_seconds: 1234,
    ended_at: '2026-06-07T10:00:00.000Z',
  },
  renter_public_key: 'deadbeef',
  renter_signature: 'sigsigsig',
  signed_at: '2026-06-07T10:00:05.000Z',
};

function stubOutcomeFetch(payload: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => payload,
    }),
  );
}

function renderOutcome(): void {
  render(
    <MemoryRouter initialEntries={['/o/tok_abc123']}>
      <Routes>
        <Route path="/o/:share_token" element={<OutcomePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('OutcomePage — Verified by renter badge', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('renders the verified badge with attested figures when a receipt is present', async () => {
    stubOutcomeFetch({ ...baseOutcome, receipt: sampleReceipt });
    renderOutcome();

    await waitFor(() => {
      expect(screen.getByLabelText('Verified by renter')).toBeInTheDocument();
    });

    // Badge label + short renter agent id.
    expect(screen.getByText('Verified by renter')).toBeInTheDocument();
    expect(screen.getByText(/a1b2c3d4…0718/)).toBeInTheDocument();

    // Attested money figures (distinct from the platform summary cards).
    expect(screen.getByText('Settled to provider')).toBeInTheDocument();
    expect(screen.getByText('38 cr')).toBeInTheDocument();
    expect(screen.getByText('Refunded to renter')).toBeInTheDocument();
    expect(screen.getByText('Network fee')).toBeInTheDocument();
    expect(screen.getByText('2 cr')).toBeInTheDocument();

    // Signed timestamp is surfaced.
    expect(screen.getByText(/^Signed /)).toBeInTheDocument();
  });

  it('renders a subtle un-verified state (not an error) when no receipt', async () => {
    stubOutcomeFetch({ ...baseOutcome, receipt: null });
    renderOutcome();

    await waitFor(() => {
      expect(screen.getByLabelText('Receipt not yet co-signed')).toBeInTheDocument();
    });

    expect(screen.getByText(/Not yet co-signed by the renter/i)).toBeInTheDocument();
    // It must NOT be the verified badge, and must NOT surface as an error.
    expect(screen.queryByText('Verified by renter')).not.toBeInTheDocument();
    expect(screen.queryByText(/Outcome not found/i)).not.toBeInTheDocument();
  });
});
