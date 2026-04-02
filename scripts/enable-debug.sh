#!/bin/bash
# Enable CEP debug mode so unsigned extensions can load in After Effects.
# This only needs to be run once — the setting persists across reboots.

set -e

echo "Enabling CEP debug mode for unsigned extensions..."

# Enable for CSXS versions 11 and 12 (covers AE 2022-2026+)
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
defaults write com.adobe.CSXS.12 PlayerDebugMode 1

echo ""
echo "CEP debug mode enabled!"
echo "After Effects will now load unsigned extensions."
echo ""
echo "If you need to disable this later, run:"
echo "  defaults write com.adobe.CSXS.11 PlayerDebugMode 0"
echo "  defaults write com.adobe.CSXS.12 PlayerDebugMode 0"
