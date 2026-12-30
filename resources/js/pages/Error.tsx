import { Logo } from '../components/Logo';

interface Props {
  error: {
    status: number;
    message: string;
  };
}

export default function Error({ error }: Props) {
  return (
    <div className="error-page">
      <header className="page-header">
        <Logo />
      </header>
      <main className="page">
        <div className="page-body prose">
          <h2>{error.status}</h2>
          <p>{error.message}</p>
          <p><a href="/map">Back to the map</a></p>
        </div>
      </main>
    </div>
  );
}
