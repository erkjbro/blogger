import { Link } from 'react-router';

import { useSession } from '../auth/session';
import { Button, Page } from '../ui';
import styles from './HomePage.module.scss';

export default function HomePage() {
  const { user } = useSession();

  return (
    <Page
      title="Verbose Octo Blog"
      docTitle="Home"
      subtitle={<code>{user ? `Signed in as ${user.name}.` : 'Not signed in.'}</code>}
    >
      <div className={styles.copy}>
        <p>
          Welcome to my blogging app! My name is{' '}
          <a href="https://erikjbrown.tech" target="_blank" rel="noopener noreferrer">
            Erik J Brown
          </a>
          . This is a sandbox project I use to try out and review web development ideas. The source code is{' '}
          <a href="https://github.com/erkjbro/verbose-octo-blog" target="_blank" rel="noopener noreferrer">
            on GitHub
          </a>
          .
        </p>
        <p>
          It started life as a MERN app and has since been rebuilt: a React 19 + TypeScript client built with Vite,
          talking to a Go API backed by Postgres. The client's API types are generated from the server's OpenAPI spec,
          and the whole stack runs locally in containers with a single <code>make up</code>.
        </p>
        <p>
          Thanks for stopping by — hopefully you enjoy browsing my little app!{' '}
          <Link to="/sandbox" aria-label="UI kit sandbox">
            🧐
          </Link>
        </p>
      </div>
      <div className={styles.actions}>
        <Button to="/blogs">Read the blogs</Button>
        {!user && (
          <Button variant="inverse" to="/signup">
            Create an account
          </Button>
        )}
      </div>
    </Page>
  );
}
