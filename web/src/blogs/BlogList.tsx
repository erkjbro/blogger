import { Link } from 'react-router';

import type { Blog } from '../api/client';
import { formatDate } from '../lib/format';
import styles from './BlogList.module.scss';

export function BlogList({ blogs, showAuthor = true }: { blogs: Blog[]; showAuthor?: boolean }) {
  return (
    <ul className={styles.list}>
      {blogs.map((blog) => (
        <li key={blog.id}>
          <BlogCard blog={blog} showAuthor={showAuthor} />
        </li>
      ))}
    </ul>
  );
}

function BlogCard({ blog, showAuthor }: { blog: Blog; showAuthor: boolean }) {
  return (
    <Link to={`/blogs/${blog.id}`} className={styles.card}>
      <article>
        <h2>{blog.title}</h2>
        {showAuthor && <p className={styles.author}>by {blog.author.name}</p>}
        <p className={styles.excerpt}>{blog.content}</p>
        <footer>
          <time dateTime={blog.createdAt}>{formatDate(blog.createdAt)}</time>
        </footer>
      </article>
    </Link>
  );
}
