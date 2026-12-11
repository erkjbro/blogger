import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ALICE, FakeApi, failWith } from '../test/fakeApi';
import { currentPath, renderApp, screen } from '../test/renderApp';
import { server } from '../test/setup';

describe('authentication', () => {
  it('sends signed-out users to login, then back to where they were going', async () => {
    const { router, user } = renderApp('/blogs/new');

    await waitFor(() => expect(currentPath(router)).toBe('/login?next=%2Fblogs%2Fnew'));
    await user.type(await screen.findByLabelText('Email'), ALICE.email);
    await user.type(screen.getByLabelText('Password'), ALICE.password);
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Write a new blog' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/blogs/new');
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('validates on the client before calling the API', async () => {
    const { user } = renderApp('/login');

    await user.type(await screen.findByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the server error for bad credentials and stays put', async () => {
    const { router, user } = renderApp('/login');

    await user.type(await screen.findByLabelText('Email'), ALICE.email);
    await user.type(screen.getByLabelText('Password'), 'wrong password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('invalid email or password');
    expect(currentPath(router)).toBe('/login');
  });

  it('puts a duplicate-email error under the email field on signup', async () => {
    const { user } = renderApp('/signup');

    await user.type(await screen.findByLabelText('Name'), 'Alice Again');
    await user.type(screen.getByLabelText('Email'), ALICE.email);
    await user.type(screen.getByLabelText('Password'), 'symbols & spaces!');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByText('Email is already registered')).toBeInTheDocument();
  });

  it('signs up a new account and welcomes them', async () => {
    const { api, user } = renderApp('/signup');

    await user.type(await screen.findByLabelText('Name'), 'Carol');
    await user.type(screen.getByLabelText('Email'), 'Carol@Example.test');
    await user.type(screen.getByLabelText('Password'), 'carol password');
    await user.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByText('Welcome, Carol!')).toBeInTheDocument();
    // Email is normalized before it's sent.
    expect(api.users.at(-1)?.email).toBe('carol@example.test');
  });

  it('logs out', async () => {
    const { router, user } = renderApp('/blogs', new FakeApi().signIn(ALICE));

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText('You have been logged out.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(currentPath(router)).toBe('/');
  });

  it('stays signed in when logging out fails', async () => {
    const { router, user } = renderApp('/blogs', new FakeApi().signIn(ALICE));
    server.use(failWith('post', '/api/auth/logout', 500, { error: 'internal server error' }));

    await user.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText("Couldn't log out. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.queryByText('You have been logged out.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled();
    expect(currentPath(router)).toBe('/blogs');
  });
});
