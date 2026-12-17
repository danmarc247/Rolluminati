#include <algorithm>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <random>
#include <vector>

constexpr double Pi = 3.141592653589793;
constexpr int Rate = 44100;

struct Frame {
    double left = 0;
    double right = 0;
};

int main() {
    double seconds;
    bool loop;
    if (!(std::cin >> seconds >> loop)) return 1;
    const int frames = std::lround(seconds * Rate);
    std::vector<Frame> room(frames);
    std::mt19937 generator(1905);
    std::uniform_real_distribution<double> noise(-1.0, 1.0);
    int instrument;
    double start, duration, note, velocity, pan;
    while (std::cin >> instrument >> start >> duration >> note >> velocity >> pan) {
        const double frequency = 440 * std::pow(2, (note - 69) / 12);
        const double angle = (pan + 1) * Pi / 4;
        const double left = std::cos(angle) * velocity;
        const double right = std::sin(angle) * velocity;
        const int offset = std::lround(start * Rate);
        const int length = std::lround((duration + 0.4) * Rate);
        double phase = 0, filteredNoise = 0;
        for (int i = 0; i < length; ++i) {
            const int position = offset + i;
            if (!loop && position >= frames) break;
            const double t = double(i) / Rate;
            const double envelope = std::exp(-std::max(0.0, t-duration) * (instrument == 1 || instrument == 2 ? 19 : 12));
            const double white = noise(generator);
            filteredNoise += 0.23 * (white - filteredNoise);
            double sample = 0;
            if (instrument == 0 || instrument == 3) {
                // Inharmonic, gently detuned piano strings and a transient hammer.
                const bool bass = instrument == 3;
                for (int partial = 1; partial <= (bass ? 7 : 10); ++partial) {
                    const double ratio = partial * std::sqrt(1 + 0.00013 * partial * partial);
                    const double a = 2 * Pi * frequency * t * ratio;
                    const double damp = std::exp(-t * (1.1 + 0.52 * partial + 0.075 * partial * partial));
                    sample += (std::sin(a) + 0.31*std::sin(a * 1.0019 + partial*0.13))
                        * damp / std::pow(partial, bass ? 1.46 : 1.22);
                }
                sample = sample * (1-std::exp(-t*630)) * 0.58 + 0.09 * filteredNoise * std::exp(-t*175);
            } else if (instrument == 1 || instrument == 2) {
                // An expressive bowed melody and a softer free-reed countervoice.
                const bool bow = instrument == 1;
                const double onset = 1 - std::exp(-t * (bow ? 31 : 48));
                const double vibrato = std::sin(2*Pi*(5.1 + note/440)*t) * (1-std::exp(-t*6));
                phase += 2*Pi*frequency/Rate * (1 + vibrato*(bow ? 0.0039 : 0.0016)-0.003*std::exp(-t*24));
                for (int partial = 1; partial <= 14; ++partial) {
                    const double hz = frequency * partial;
                    if (hz >= Rate / 2) break;
                    const double formant = 0.55 + 0.7*std::exp(-std::pow((hz-(bow ? 1000 : 680))/560, 2));
                    const double weight = (!bow && partial % 2 == 0) ? 0.35 : 1;
                    sample += std::sin(phase * partial + 0.17 * partial) * formant * weight / std::pow(partial, bow ? 1.18 : 1.38);
                }
                sample = onset * (sample * 0.51 + filteredNoise*0.031) * (0.90 + 0.10*std::sin(12*t));
            } else if (instrument == 4) {
                // Short broadband impact and a few irregular solid-body resonances.
                const double attack = 1-std::exp(-9000*t);
                sample = attack * (0.65*(white-filteredNoise)*std::exp(-t*185)
                    + 0.9*std::sin(2*Pi*frequency*t)*std::exp(-t*115)
                    + 0.46*std::sin(2*Pi*frequency*1.72*t)*std::exp(-t*145)
                    + 0.21*std::sin(2*Pi*frequency*3.13*t)*std::exp(-t*230));
            } else if (instrument == 5) {
                // Small metal or cut-glass resonator.
                const double a = 2 * Pi * frequency * t;
                sample = (1-std::exp(-t*1000)) * (0.68 * std::sin(a)*std::exp(-t*7)
                    + 0.26 * std::sin(a*2.013)*std::exp(-t*12)
                    + 0.19 * std::sin(a*3.443)*std::exp(-t*18)
                    + 0.10 * std::sin(a*5.61)*std::exp(-t*29));
            } else {
                // Bowed-glass-like tones with slow blooms and beating partials.
                const double a = 2 * Pi * frequency * t;
                const double swell = std::pow(1-std::exp(-t*3.7), 2) * std::exp(-t*.72);
                sample = swell * (.55*std::sin(a) + .21*std::sin(a*1.0016+0.18)
                    + .15*std::sin(a*2.0021)*std::exp(-t*.4)
                    + .065*std::sin(a*3.009)*std::exp(-t*.8)
                    + .028*std::sin(a*4.73)*std::exp(-t*1.1));
            }
            auto &frame = room[(position + frames) % frames];
            frame.left += sample * envelope * left;
            frame.right += sample * envelope * right;
        }
    }

    // Early reflections and a diffuse, short stereo room tail.
    for (int i = 0; i < frames; ++i) {
        double left = room[i].left;
        double right = room[i].right;
        for (int reflection = 0; reflection < 15; ++reflection) {
            const int offset = int(Rate * (0.013 + 0.0097*reflection + 0.00036*reflection*reflection));
            int from = i-offset;
            if (from < 0 && !loop) continue;
            const auto &echo = room[(from+frames) % frames];
            const double gain = 0.074 * std::exp(-0.175*reflection) * (reflection % 3 == 2 ? -0.75 : 1);
            left += gain * (0.28*echo.left + 0.72*echo.right);
            right += gain * (0.72*echo.left + 0.28*echo.right);
        }
        const double fade = loop ? 1 : std::clamp(double(frames-i)/350, 0.0, 1.0);
        const int16_t pcm[] = {
            int16_t(std::tanh(left)*fade*32767),
            int16_t(std::tanh(right)*fade*32767),
        };
        std::cout.write(reinterpret_cast<const char*>(pcm), sizeof(pcm));
    }
}
