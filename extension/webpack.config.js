const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = {
  entry: {
    content: './src/content/index.ts',
    background: './src/background/index.ts',
    popup: './src/popup/popup.ts'
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: 'ts-loader',
        exclude: /node_modules/
      }
    ]
  },
  resolve: {
    extensions: ['.ts', '.js']
  },
  plugins: [
    new CopyPlugin({
      patterns: [
        { from: 'public', to: '.' }
      ]
    })
  ],
  // Production optimizations
  optimization: {
    minimize: true,
    splitChunks: false, // Keep bundles separate for extension
    usedExports: true,  // Tree shaking
  },
  // No source maps in production for smaller bundles
  devtool: process.env.NODE_ENV === 'development' ? 'source-map' : false,
  // Performance hints
  performance: {
    hints: 'warning',
    maxAssetSize: 250000,    // 250KB
    maxEntrypointSize: 250000
  }
};
