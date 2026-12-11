import { isRouteErrorResponse, useRouteError } from 'react-router';

import { Button, ErrorMessage, Page } from '../ui';

/** Last-resort error screen, e.g. a lazy chunk that failed to load after a redeploy. */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error';

  return (
    <Page title="Something went wrong" accent="secondary">
      <ErrorMessage message={message} />
      <Button onClick={() => window.location.reload()}>Reload the page</Button>
    </Page>
  );
}
