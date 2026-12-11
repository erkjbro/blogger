import { NavLink, useNavigate } from 'react-router';

import { useLogout, useSession } from '../auth/session';
import { Button, useToast } from '../ui';
import styles from './Navbar.module.scss';

const linkClass = ({ isActive }: { isActive: boolean }) => (isActive ? styles.active : undefined);

export function Navbar() {
  const { user, isPending } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const notify = useToast();

  const handleLogout = () =>
    logout.mutate(undefined, {
      onSuccess: () => {
        notify('You have been logged out.');
        void navigate('/');
      },
      onError: () => notify("Couldn't log out. Check your connection and try again."),
    });

  return (
    <nav className={styles.navbar} aria-label="Main">
      <NavLink to="/" className={styles.brand}>
        Verbose Octo Blog
      </NavLink>
      <ul>
        <li>
          <NavLink to="/" end className={linkClass}>
            Home
          </NavLink>
        </li>
        <li>
          <NavLink to="/blogs" end className={linkClass}>
            Blogs
          </NavLink>
        </li>
        {isPending ? null : user ? (
          <>
            <li>
              <NavLink to="/blogs/new" className={linkClass}>
                New Blog
              </NavLink>
            </li>
            <li>
              <NavLink to="/account" className={linkClass}>
                Account
              </NavLink>
            </li>
            <li>
              <Button className={styles.logout} onClick={handleLogout} disabled={logout.isPending}>
                Log out
              </Button>
            </li>
          </>
        ) : (
          <li>
            <NavLink to="/login" className={linkClass}>
              Log in
            </NavLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
