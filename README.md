# Chess Profile

A modern web application for viewing and analyzing Chess.com player statistics with an elegant UI and efficient caching system.

## Overview

Chess Profile is a Next.js application that allows users to search for Chess.com players and view their statistics in a beautifully designed interface. The application provides detailed insights into a player's performance, including:

- Current rating for the selected game mode
- Win/loss/draw statistics
- Current win streak for the selected game mode
- Visual representation of performance metrics

## Architecture

The application follows a clean, layered architecture:

- **Client**: React components that handle the user interface and interactions
- **Database**: Firebase Firestore to store player data
- **Internal API**: Next.js API routes that handle authentication and data processing
- **External API**: Chess.com's public API for player data

## Key Features

- **Real-time statistics**: Fetch the latest player data from Chess.com
- **Data Storage**: Firebase Firestore to store player data
- **Responsive design**: Beautiful UI that works on desktop and mobile
- **Error handling**: Graceful handling of API failures with retry mechanisms
- **Authentication**: API key protection for internal endpoints
- **Win streak calculation**: Specialized algorithm to determine current win streaks

## Technologies Used

- **Frontend**: React, TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI
- **Backend**: Next.js API Routes
- **Database**: Firebase Firestore
- **Data Fetching**: Fetch API with retry mechanism
- **Date/Time Handling**: Luxon
- **Deployment**: Vercel (or your deployment platform)

## Usage

1. Enter a valid Chess.com username in the search box
2. View detailed statistics about the player
3. Click on specific metrics to see additional details
4. Choose a Game mode: All, Rapid, Blitz, or Bullet
5. Choose All time, Last 7 days, Last 30 days, Last 90 days, or Last year

The All option combines Rapid, Blitz, and Bullet. All time uses lifetime profile
statistics. The other options count completed, rated standard chess games
over the last 7, 30, 90, or 365 days. The app preloads recent history when
the profile opens and caches its summaries for one hour.

Both filters apply to Games, Win rate, and the Performance breakdown. The bar
shows the share of wins, draws, and losses. Select an outcome to see details
by mode. Win rate includes draws in the total and shows a dash for zero games.

Choose an individual mode to see Rating and Win streak. Both show current
values regardless of the selected period. The streak counts consecutive
rated wins in that mode in the last 90 days. A loss or draw in the same mode
ends the streak. Select either card for details.

Run `npm test` for date-window, result classification, archive, and API cache tests.

## Code Structure

- `/src/components`: UI components
- `/src/pages`: Next.js pages and API routes
- `/src/utils`: Utility functions for data processing
- `/src/middlewares`: API middleware (authentication)
- `/src/types.ts`: TypeScript type definitions

## Performance Optimizations

- **Caching**: Responses are cached in Firebase Firestore for 1 hour
- **Retry Mechanism**: API calls use exponential backoff for reliability
- **Minimal Dependencies**: Lightweight dependency footprint

## Potential Future Improvements

- Add rating history charts over time
- Add comparative analysis between players

## License

[MIT](LICENSE)

## Author

[Ricky DeFazio](https://rickydefazio.github.io/)

---

Feel free to reach out with any questions or improvements!
