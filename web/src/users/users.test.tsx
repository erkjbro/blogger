import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ALICE, BOB, FakeApi } from '../test/fakeApi';
import { currentPath, renderApp, screen } from '../test/renderApp';

describe('public profile', () => {
  it("lists a user's blogs without their email", async () => {
    renderApp(`/users/${ALICE.id}`);

    expect(await screen.findByRole('heading', { name: 'Alice' })).toBeInTheDocument();
    expect(await screen.findByText('Post number 1')).toBeInTheDocument();
    expect(screen.queryByText('Post number 2')).not.toBeInTheDocument(); // Bob's
    expect(screen.queryByText(ALICE.email)).not.toBeInTheDocument();
  });

  it('shows an empty state for a user with no blogs', async () => {
    const api = new FakeApi();
    api.blogs = [];
    renderApp(`/users/${BOB.id}`, api);
    expect(await screen.findByText("Bob hasn't published anything yet.")).toBeInTheDocument();
  });
});

describe('account settings', () => {
  it('updates the name everywhere it shows', async () => {
    const { api, user } = renderApp('/account', new FakeApi().signIn(ALICE));
    const name = await screen.findByLabelText('Name');
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled(); // nothing changed yet

    await user.clear(name);
    await user.type(name, 'Alice B.');
    await user.click(save);

    expect(await screen.findByText('Account updated.')).toBeInTheDocument();
    expect(api.users.find((u) => u.id === ALICE.id)?.name).toBe('Alice B.');
  });

  it('reports a taken email under the field', async () => {
    const { user } = renderApp('/account', new FakeApi().signIn(ALICE));
    const email = await screen.findByLabelText('Email');

    await user.clear(email);
    await user.type(email, BOB.email);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
  });

  it('deletes the account after confirmation and signs out', async () => {
    const { api, router, user } = renderApp('/account', new FakeApi().signIn(ALICE));

    await user.click(await screen.findByRole('button', { name: 'Delete your account' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete my account' }));

    expect(await screen.findByText('Your account and blogs have been deleted.')).toBeInTheDocument();
    expect(currentPath(router)).toBe('/');
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(api.users.some((u) => u.id === ALICE.id)).toBe(false);
  });
});
