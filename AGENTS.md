<!-- codex-claude-policy:start -->
# 共同開発方針

- Claude Codeのトークン消費を抑えることを優先する。
- Codexが進行管理、調査、実装、テスト、修正、最終確認を担当する。
- Claude Codeは、Codexで解決できない問題か重要な設計判断が必要な場合だけ相談する。毎回のClaudeレビュー、定期的な相互呼び出しは行わない。
- Claudeへ渡すのは必要な差分、短い要約、具体的な質問だけ。リポジトリ全体、会話履歴、長いログを渡さない。
- Claudeは助言のみを返し、Codexを直接・間接に呼び出さない。実装と検証はCodexが引き取る。
- Claudeへの相談は同一タスクにつき原則1回。同じ作業のためにタスクIDを変えて制限を回避しない。追加相談はユーザーが明示的に指示した場合のみ。
- 相談には `~/.local/bin/agent-collab` を使い、同じプロジェクトとタスクIDで回数を記録する。詳細は `~/.local/share/codex-claude/README.md`。通常の作業ではこの文書だけで足りる。
<!-- codex-claude-policy:end -->
