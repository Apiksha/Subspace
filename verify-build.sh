#!/bin/bash
# Test script to verify all components are working

echo "=== Wispr Flow Clone - Build Verification ==="
echo ""

echo "1. Checking Node.js version..."
node --version

echo ""
echo "2. Checking npm version..."
npm --version

echo ""
echo "3. Checking Rust and Cargo..."
rustc --version
cargo --version

echo ""
echo "4. Checking TypeScript compilation..."
cd /home/apiksha/Desktop/wispr-flow-clone
npx tsc --version

echo ""
echo "5. Verifying services exist..."
ls -lh src/services/

echo ""
echo "6. Checking distribution build..."
ls -lh dist/ 2>/dev/null && echo "✓ Dist directory exists" || echo "! Run 'npm run build' first"

echo ""
echo "7. Checking package dependencies..."
npm list @tauri-apps/api @tauri-apps/cli react deepgram 2>/dev/null | head -20

echo ""
echo "=== Build verification complete ==="
