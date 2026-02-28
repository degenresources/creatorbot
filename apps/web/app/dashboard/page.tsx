import QuestForm from './QuestForm';
import QuestList from './QuestList';

export default function Dashboard() {
  return (
    <main>
      <div className="header">
        <h1>Brand Dashboard</h1>
        <p>Create quests, fund escrow, and track completions.</p>
      </div>
      <div className="grid">
        <QuestForm />
        <QuestList />
      </div>
    </main>
  );
}
