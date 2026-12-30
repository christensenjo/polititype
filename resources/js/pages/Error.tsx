import { Logo } from '../components/Logo';

interface Props {
  error: {
    status: number;
    message: string;
  };
}

export default function Error({ error }: Props) {
  return (
    <div className="app">
      <header className="app-header">
        <Logo tagline="a map of American political vocabulary" />
      </header>
      <main className="page">
        <div className="prose">
          <h2>{error.status}</h2>
          <p>{error.message}</p>
          <p><a href="/">Back to the map</a></p>
        </div>
      </main>
    </div>
  );
}
