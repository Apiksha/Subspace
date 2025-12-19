#!/bin/bash
# Quick development server for testing the UI without Tauri desktop wrapper
# Useful for rapid iteration on the React components

echo "Starting Wispr Flow development server..."
echo "App will be available at http://localhost:5173"
echo ""
echo "Note: This runs the web version only. To test the desktop app:"
echo "  npm run tauri dev"
echo ""

cd /home/apiksha/Desktop/wispr-flow-clone
npm run dev
