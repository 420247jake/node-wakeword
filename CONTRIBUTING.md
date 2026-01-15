# Contributing to Node Wake Word

First off, thank you for considering contributing! 🎉

## How Can I Contribute?

### Reporting Bugs

- Use the GitHub issue tracker
- Include your OS, Node.js version, and error messages
- Provide steps to reproduce the issue

### Suggesting Features

- Open an issue with the "enhancement" label
- Describe the use case and expected behavior

### Pull Requests

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Test thoroughly
5. Commit with clear messages (`git commit -m 'Add amazing feature'`)
6. Push to your branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

## Development Setup

```bash
git clone https://github.com/yourusername/node-wakeword.git
cd node-wakeword
npm install
npm run download-models
npm start
```

## Code Style

- Use ES modules (import/export)
- Follow existing code formatting
- Add comments for complex logic
- Update documentation for new features

## Testing

Before submitting:

1. Test on your platform (Windows/macOS/Linux)
2. Verify wake word detection works
3. Check for memory leaks in long-running scenarios

## Areas for Contribution

- 🎯 Additional wake word models
- 🔊 Alternative audio input methods (WebRTC, etc.)
- 📱 React Native / Electron integration
- 📖 Documentation improvements
- 🐛 Bug fixes

## Questions?

Open an issue or reach out!
