import { Button, Page } from '../ui';

export default function NotFoundPage({ message = "We couldn't find that page." }: { message?: string }) {
  return (
    <Page title="Not found" accent="secondary">
      <p>{message}</p>
      <Button to="/">Go home</Button>
    </Page>
  );
}
