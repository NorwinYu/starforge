/**
 * Encodes a numbered sequence of JPEG frames, and a WAV score if there is one, into an H.264 / AAC MP4.
 * It uses only what macOS ships (AVFoundation), so the trailer needs no encoder installed on the machine.
 *
 *   clang -fobjc-arc -O2 -framework AVFoundation -framework CoreGraphics -framework ImageIO \
 *         tools/trailer/encode.m -o build/trailer/encode
 *   build/trailer/encode --frames <dir> --out <file.mp4> [--fps 30] [--width 1920] [--height 1080]
 *         [--audio score.wav] [--bitrate 24000000]
 *   build/trailer/encode --probe <file.mp4>
 *   build/trailer/encode --still <file.mp4> <seconds> <out.png>
 *   build/trailer/encode --compare <file.mp4> <seconds> <frame.jpg>
 *   build/trailer/encode --sync <file.mp4> <score.wav>
 *
 * The frames are the .jpg files of <dir> in name order; each one is written at its index divided by the frame
 * rate. tools/trailer/encode.mjs lays the shots out in that order, builds this tool and calls it.
 */
#import <Foundation/Foundation.h>
#import <AVFoundation/AVFoundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>

static void Fail(NSString *message) {
    fprintf(stderr, "%s\n", message.UTF8String);
    exit(1);
}

static AVURLAsset *Open(NSString *path) {
    return [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:path] options:nil];
}

/** What is in a finished file: how long it is, what tracks it has and how many frames the video holds. */
static void Probe(NSString *path) {
    AVURLAsset *asset = Open(path);
    printf("duration %.3f s\n", CMTimeGetSeconds(asset.duration));
    for (AVAssetTrack *t in asset.tracks) {
        printf("track %s %.0fx%.0f %.0f kb/s %.3f s\n", t.mediaType.UTF8String, t.naturalSize.width,
               t.naturalSize.height, t.estimatedDataRate / 1000.0, CMTimeGetSeconds(t.timeRange.duration));
    }
    AVAssetTrack *video = [[asset tracksWithMediaType:AVMediaTypeVideo] firstObject];
    if (!video) Fail(@"no video track");
    NSError *error = nil;
    AVAssetReader *reader = [AVAssetReader assetReaderWithAsset:asset error:&error];
    if (!reader) Fail(error.localizedDescription);
    AVAssetReaderTrackOutput *output = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:video outputSettings:nil];
    [reader addOutput:output];
    [reader startReading];
    unsigned long count = 0;
    CMSampleBufferRef sample;
    while ((sample = [output copyNextSampleBuffer])) {
        CFRelease(sample);
        count++;
    }
    printf("frames %lu\n", count);
}

/** One decoded picture of a finished file, to look at what the encoder really wrote. */
static void Still(NSString *path, double seconds, NSString *outPath) {
    AVAssetImageGenerator *generator = [AVAssetImageGenerator assetImageGeneratorWithAsset:Open(path)];
    generator.requestedTimeToleranceBefore = kCMTimeZero;
    generator.requestedTimeToleranceAfter = kCMTimeZero;
    NSError *error = nil;
    CGImageRef image = [generator copyCGImageAtTime:CMTimeMakeWithSeconds(seconds, 600) actualTime:NULL error:&error];
    if (!image) Fail(error.localizedDescription);
    CGImageDestinationRef dest = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:outPath],
                                                                 (__bridge CFStringRef)@"public.png", 1, NULL);
    if (!dest) Fail(@"cannot create the picture file");
    CGImageDestinationAddImage(dest, image, NULL);
    if (!CGImageDestinationFinalize(dest)) Fail(@"cannot write the picture file");
    CFRelease(dest);
    CGImageRelease(image);
    printf("wrote %s at %.3f s\n", outPath.UTF8String, seconds);
}

/** A drawing context over `bytes` for a picture, in the picture's own colour space when that is possible. */
static CGContextRef DrawInto(CGImageRef image, uint8_t *bytes, size_t w, size_t h) {
    CGColorSpaceRef device = CGColorSpaceCreateDeviceRGB();
    CGColorSpaceRef own = CGImageGetColorSpace(image);
    CGContextRef context = NULL;
    if (own) {
        context = CGBitmapContextCreate(bytes, w, h, 8, w * 4, own,
                                        (CGBitmapInfo)kCGImageAlphaNoneSkipLast | kCGBitmapByteOrderDefault);
    }
    if (!context) {
        context = CGBitmapContextCreate(bytes, w, h, 8, w * 4, device,
                                        (CGBitmapInfo)kCGImageAlphaNoneSkipLast | kCGBitmapByteOrderDefault);
    }
    CGColorSpaceRelease(device);
    if (!context) Fail(@"cannot make a drawing context");
    CGContextDrawImage(context, CGRectMake(0, 0, w, h), image);
    return context;
}

/**
 * How far a decoded picture of a finished file is from the frame it was made from: the mean difference per channel,
 * 0 to 255. A film cut in the wrong order, or written with the wrong colours, shows up here.
 */
static void Compare(NSString *path, double seconds, NSString *framePath) {
    AVAssetImageGenerator *generator = [AVAssetImageGenerator assetImageGeneratorWithAsset:Open(path)];
    generator.requestedTimeToleranceBefore = kCMTimeZero;
    generator.requestedTimeToleranceAfter = kCMTimeZero;
    NSError *error = nil;
    CGImageRef image = [generator copyCGImageAtTime:CMTimeMakeWithSeconds(seconds, 600) actualTime:NULL error:&error];
    if (!image) Fail(error.localizedDescription);
    CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:framePath], NULL);
    CGImageRef frame = source ? CGImageSourceCreateImageAtIndex(source, 0, NULL) : NULL;
    if (source) CFRelease(source);
    if (!frame) Fail([NSString stringWithFormat:@"cannot read %@", framePath]);
    size_t w = CGImageGetWidth(image);
    size_t h = CGImageGetHeight(image);
    if (w != CGImageGetWidth(frame) || h != CGImageGetHeight(frame)) Fail(@"the picture and the frame differ in size");
    uint8_t *a = calloc(h, w * 4);
    uint8_t *b = calloc(h, w * 4);
    if (!a || !b) Fail(@"out of memory");
    CGContextRef ca = DrawInto(image, a, w, h);
    CGContextRef cb = DrawInto(frame, b, w, h);
    CGContextRelease(ca);
    CGContextRelease(cb);
    double sum = 0;
    double bias[3] = {0, 0, 0};
    for (size_t i = 0; i < h * w * 4; i += 4) {
        for (size_t c = 0; c < 3; c++) {
            int d = (int)a[i + c] - (int)b[i + c];
            sum += abs(d);
            bias[c] += d;
        }
    }
    /* The bias is the mean of the difference in red, green and blue: a colour that has moved shows up here at once. */
    printf("difference %.2f / 255, bias %+.2f %+.2f %+.2f\n", sum / (double)(h * w * 3), bias[0] / (double)(h * w),
           bias[1] / (double)(h * w), bias[2] / (double)(h * w));
    free(a);
    free(b);
    CGImageRelease(image);
    CGImageRelease(frame);
}

/** The first `count` samples of the first sound track of a file, as one channel (the mean of the two) at 48 kHz. */
static NSUInteger ReadSound(NSString *path, NSUInteger count, float *out) {
    AVURLAsset *asset = Open(path);
    NSArray<AVAssetTrack *> *tracks = [asset tracksWithMediaType:AVMediaTypeAudio];
    if (tracks.count == 0) Fail([NSString stringWithFormat:@"no sound in %@", path]);
    NSError *error = nil;
    AVAssetReader *reader = [AVAssetReader assetReaderWithAsset:asset error:&error];
    if (!reader) Fail(error.localizedDescription);
    NSDictionary *pcm = @{
        AVFormatIDKey : @(kAudioFormatLinearPCM),
        AVLinearPCMBitDepthKey : @16,
        AVLinearPCMIsFloatKey : @NO,
        AVLinearPCMIsBigEndianKey : @NO,
        AVLinearPCMIsNonInterleaved : @NO,
        AVSampleRateKey : @48000,
        AVNumberOfChannelsKey : @2,
    };
    AVAssetReaderTrackOutput *output = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:tracks[0] outputSettings:pcm];
    [reader addOutput:output];
    [reader startReading];
    NSUInteger filled = 0;
    CMSampleBufferRef sample;
    while (filled < count && (sample = [output copyNextSampleBuffer])) {
        CMBlockBufferRef block = CMSampleBufferGetDataBuffer(sample);
        size_t length = block ? CMBlockBufferGetDataLength(block) : 0;
        NSUInteger frames = MIN((NSUInteger)CMSampleBufferGetNumSamples(sample), count - filled);
        if (frames * 4 > length) frames = length / 4;
        int16_t *data = malloc(frames * 4 + 4);
        if (!data) Fail(@"out of memory");
        if (frames > 0 && CMBlockBufferCopyDataBytes(block, 0, frames * 4, data) != kCMBlockBufferNoErr) Fail(@"cannot read the samples");
        /* Interleaved 16-bit stereo: four bytes a frame. */
        for (NSUInteger i = 0; i < frames; i++) out[filled + i] = (data[i * 2] + data[i * 2 + 1]) / 65536.0f;
        free(data);
        filled += frames;
        CFRelease(sample);
    }
    return filled;
}

/**
 * How far the sound of a finished file is from the score it was made from: the lag in milliseconds that lines the
 * two up best, and how alike they are there (1 is the same sound). Nobody can listen to the film here, so this is
 * what says that its hits fall on its cuts.
 */
static void Sync(NSString *path, NSString *scorePath) {
    const int SR = 48000;
    const int COUNT = SR * 2;
    const int RANGE = SR / 5;
    float *filmSamples = calloc(COUNT, sizeof(float));
    float *scoreSamples = calloc(COUNT, sizeof(float));
    if (!filmSamples || !scoreSamples) Fail(@"out of memory");
    NSUInteger filmCount = ReadSound(path, COUNT, filmSamples);
    NSUInteger scoreCount = ReadSound(scorePath, COUNT, scoreSamples);
    if (filmCount < COUNT || scoreCount < COUNT) Fail(@"the sound is shorter than two seconds");
    /* How alike the two are at each lag, from -1 to 1: the plain sum would favour wherever the score is loudest. */
    double best = -2;
    int bestLag = 0;
    for (int lag = -RANGE; lag <= RANGE; lag++) {
        double sum = 0;
        double filmSquare = 0;
        double scoreSquare = 0;
        for (int i = RANGE; i < COUNT - RANGE; i++) {
            sum += (double)filmSamples[i + lag] * scoreSamples[i];
            filmSquare += (double)filmSamples[i + lag] * filmSamples[i + lag];
            scoreSquare += (double)scoreSamples[i] * scoreSamples[i];
        }
        double norm = sqrt(filmSquare * scoreSquare);
        double alike = norm > 0 ? sum / norm : 0;
        if (alike > best) {
            best = alike;
            bestLag = lag;
        }
    }
    printf("sound offset %.2f ms, match %.3f\n", bestLag * 1000.0 / SR, best);
    free(filmSamples);
    free(scoreSamples);
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        /* Progress is printed as it happens, even where the output is a pipe. */
        setvbuf(stdout, NULL, _IOLBF, 0);
        NSMutableArray<NSString *> *args = [NSMutableArray array];
        for (int i = 1; i < argc; i++) [args addObject:[NSString stringWithUTF8String:argv[i]]];

        if (args.count > 0 && [args[0] isEqualToString:@"--probe"]) {
            if (args.count != 2) Fail(@"usage: --probe file.mp4");
            Probe(args[1]);
            return 0;
        }
        if (args.count > 0 && [args[0] isEqualToString:@"--still"]) {
            if (args.count != 4) Fail(@"usage: --still file.mp4 seconds out.png");
            Still(args[1], args[2].doubleValue, args[3]);
            return 0;
        }
        if (args.count > 0 && [args[0] isEqualToString:@"--compare"]) {
            if (args.count != 4) Fail(@"usage: --compare file.mp4 seconds frame.jpg");
            Compare(args[1], args[2].doubleValue, args[3]);
            return 0;
        }
        if (args.count > 0 && [args[0] isEqualToString:@"--sync"]) {
            if (args.count != 3) Fail(@"usage: --sync file.mp4 score.wav");
            Sync(args[1], args[2]);
            return 0;
        }

        NSString *framesDir = nil;
        NSString *outPath = nil;
        NSString *audioPath = nil;
        int fps = 30;
        int width = 1920;
        int height = 1080;
        long long bitrate = 24000000;
        for (NSUInteger i = 0; i < args.count; i++) {
            NSString *a = args[i];
            if (i + 1 >= args.count) Fail([NSString stringWithFormat:@"missing value after %@", a]);
            NSString *v = args[++i];
            if ([a isEqualToString:@"--frames"]) framesDir = v;
            else if ([a isEqualToString:@"--out"]) outPath = v;
            else if ([a isEqualToString:@"--audio"]) audioPath = v;
            else if ([a isEqualToString:@"--fps"]) fps = v.intValue;
            else if ([a isEqualToString:@"--width"]) width = v.intValue;
            else if ([a isEqualToString:@"--height"]) height = v.intValue;
            else if ([a isEqualToString:@"--bitrate"]) bitrate = v.longLongValue;
            else Fail([NSString stringWithFormat:@"unknown argument %@", a]);
        }
        if (!framesDir || !outPath) Fail(@"--frames and --out are required");

        NSError *error = nil;
        NSArray<NSString *> *names = [[NSFileManager defaultManager] contentsOfDirectoryAtPath:framesDir error:&error];
        if (!names) Fail(error.localizedDescription);
        NSMutableArray<NSString *> *files = [NSMutableArray array];
        for (NSString *n in names) if ([n.pathExtension isEqualToString:@"jpg"]) [files addObject:n];
        [files sortUsingSelector:@selector(compare:)];
        if (files.count == 0) Fail([NSString stringWithFormat:@"no frames in %@", framesDir]);
        [[NSFileManager defaultManager] removeItemAtPath:outPath error:NULL];

        AVAssetWriter *writer = [AVAssetWriter assetWriterWithURL:[NSURL fileURLWithPath:outPath]
                                                         fileType:AVFileTypeMPEG4
                                                            error:&error];
        if (!writer) Fail(error.localizedDescription);
        writer.shouldOptimizeForNetworkUse = YES;

        NSDictionary *videoSettings = @{
            AVVideoCodecKey : AVVideoCodecTypeH264,
            AVVideoWidthKey : @(width),
            AVVideoHeightKey : @(height),
            AVVideoColorPropertiesKey : @{
                AVVideoColorPrimariesKey : AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey : AVVideoTransferFunction_ITU_R_709_2,
                AVVideoYCbCrMatrixKey : AVVideoYCbCrMatrix_ITU_R_709_2,
            },
            AVVideoCompressionPropertiesKey : @{
                AVVideoAverageBitRateKey : @(bitrate),
                AVVideoProfileLevelKey : AVVideoProfileLevelH264HighAutoLevel,
                AVVideoMaxKeyFrameIntervalKey : @(fps * 2),
                AVVideoAllowFrameReorderingKey : @YES,
            },
        };
        AVAssetWriterInput *videoInput = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeVideo
                                                                            outputSettings:videoSettings];
        videoInput.expectsMediaDataInRealTime = NO;
        NSDictionary *bufferAttributes = @{
            (NSString *)kCVPixelBufferPixelFormatTypeKey : @(kCVPixelFormatType_32BGRA),
            (NSString *)kCVPixelBufferWidthKey : @(width),
            (NSString *)kCVPixelBufferHeightKey : @(height),
            (NSString *)kCVPixelBufferCGImageCompatibilityKey : @YES,
            (NSString *)kCVPixelBufferCGBitmapContextCompatibilityKey : @YES,
        };
        AVAssetWriterInputPixelBufferAdaptor *adaptor =
            [AVAssetWriterInputPixelBufferAdaptor assetWriterInputPixelBufferAdaptorWithAssetWriterInput:videoInput
                                                                          sourcePixelBufferAttributes:bufferAttributes];
        [writer addInput:videoInput];

        /* The score comes in as a WAV and goes out as AAC: the reader hands over the samples, the writer encodes them. */
        AVAssetWriterInput *audioInput = nil;
        AVAssetReader *audioReader = nil;
        AVAssetReaderTrackOutput *audioOutput = nil;
        if (audioPath) {
            AVURLAsset *asset = Open(audioPath);
            NSArray<AVAssetTrack *> *tracks = [asset tracksWithMediaType:AVMediaTypeAudio];
            if (tracks.count == 0) Fail([NSString stringWithFormat:@"no audio track in %@", audioPath]);
            NSDictionary *audioSettings = @{
                AVFormatIDKey : @(kAudioFormatMPEG4AAC),
                AVSampleRateKey : @48000,
                AVNumberOfChannelsKey : @2,
                AVEncoderBitRateKey : @256000,
            };
            audioInput = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeAudio outputSettings:audioSettings];
            audioInput.expectsMediaDataInRealTime = NO;
            [writer addInput:audioInput];
            audioReader = [AVAssetReader assetReaderWithAsset:asset error:&error];
            if (!audioReader) Fail(error.localizedDescription);
            NSDictionary *pcm = @{
                AVFormatIDKey : @(kAudioFormatLinearPCM),
                AVLinearPCMBitDepthKey : @16,
                AVLinearPCMIsFloatKey : @NO,
                AVLinearPCMIsBigEndianKey : @NO,
                AVLinearPCMIsNonInterleaved : @NO,
                AVSampleRateKey : @48000,
                AVNumberOfChannelsKey : @2,
            };
            audioOutput = [AVAssetReaderTrackOutput assetReaderTrackOutputWithTrack:tracks[0] outputSettings:pcm];
            [audioReader addOutput:audioOutput];
        }

        if (![writer startWriting]) Fail([NSString stringWithFormat:@"cannot start writing: %@", writer.error]);
        [writer startSessionAtSourceTime:kCMTimeZero];

        /*
         * The score is written on a thread of its own, as fast as the writer takes it, and it ends with the picture.
         * A writer that is given the pictures to their end first, and only then the sound, stops taking the
         * pictures: a film of any length never finishes.
         */
        dispatch_semaphore_t scoreDone = dispatch_semaphore_create(0);
        __block unsigned long buffers = 0;
        __block NSString *scoreError = nil;
        __block CMTime scoreEnd = kCMTimeZero;
        CMTime filmEnd = CMTimeMake((int64_t)files.count, (int32_t)fps);
        if (audioInput) {
            [audioReader startReading];
            dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
                CMSampleBufferRef sample;
                while ((sample = [audioOutput copyNextSampleBuffer])) {
                    CMTime start = CMSampleBufferGetPresentationTimeStamp(sample);
                    CMTime length = CMSampleBufferGetDuration(sample);
                    if (CMTIME_IS_INVALID(length)) length = CMTimeMake(CMSampleBufferGetNumSamples(sample), 48000);
                    if (CMTimeCompare(start, filmEnd) >= 0) {
                        CFRelease(sample);
                        break;
                    }
                    while (!audioInput.isReadyForMoreMediaData) [NSThread sleepForTimeInterval:0.004];
                    BOOL ok = [audioInput appendSampleBuffer:sample];
                    CFRelease(sample);
                    if (!ok) {
                        scoreError = [NSString stringWithFormat:@"cannot append audio: %@", writer.error];
                        break;
                    }
                    scoreEnd = CMTimeAdd(start, length);
                    buffers++;
                }
                [audioInput markAsFinished];
                dispatch_semaphore_signal(scoreDone);
            });
        }

        CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB();
        for (NSUInteger i = 0; i < files.count; i++) {
            while (!videoInput.isReadyForMoreMediaData) [NSThread sleepForTimeInterval:0.004];
            NSURL *url = [NSURL fileURLWithPath:[framesDir stringByAppendingPathComponent:files[i]]];
            CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)url, NULL);
            CGImageRef image = source ? CGImageSourceCreateImageAtIndex(source, 0, NULL) : NULL;
            if (source) CFRelease(source);
            if (!image) Fail([NSString stringWithFormat:@"cannot read %@", files[i]]);
            CVPixelBufferRef buffer = NULL;
            if (CVPixelBufferPoolCreatePixelBuffer(NULL, adaptor.pixelBufferPool, &buffer) != kCVReturnSuccess || !buffer) {
                Fail(@"cannot make a pixel buffer");
            }
            CVPixelBufferLockBaseAddress(buffer, 0);
            /* The buffer is B, G, R, A in memory, and the drawing context has to be told so, or red and blue change places. */
            CGContextRef context = CGBitmapContextCreate(CVPixelBufferGetBaseAddress(buffer), (size_t)width, (size_t)height, 8,
                                                        CVPixelBufferGetBytesPerRow(buffer), space,
                                                        (CGBitmapInfo)kCGImageAlphaNoneSkipFirst | kCGBitmapByteOrder32Little);
            if (context) {
                CGContextDrawImage(context, CGRectMake(0, 0, width, height), image);
                CGContextRelease(context);
            }
            CVPixelBufferUnlockBaseAddress(buffer, 0);
            CGImageRelease(image);
            if (![adaptor appendPixelBuffer:buffer withPresentationTime:CMTimeMake((int64_t)i, (int32_t)fps)]) {
                Fail([NSString stringWithFormat:@"cannot append frame %lu: %@", (unsigned long)i, writer.error]);
            }
            CVPixelBufferRelease(buffer);
            if (i % 300 == 0) printf("frame %lu of %lu\n", (unsigned long)i, (unsigned long)files.count);
        }
        [videoInput markAsFinished];

        if (audioInput) {
            dispatch_semaphore_wait(scoreDone, DISPATCH_TIME_FOREVER);
            if (scoreError) Fail(scoreError);
            if (audioReader.status == AVAssetReaderStatusFailed) Fail(audioReader.error.localizedDescription ?: @"the score could not be read");
            if (CMTimeCompare(scoreEnd, CMTimeSubtract(filmEnd, CMTimeMakeWithSeconds(0.1, 600))) < 0) fprintf(stderr, "warning: the score ends before the picture\n");
            printf("audio buffers %lu\n", buffers);
        }
        /* The file ends with the last picture, whatever the last piece of sound runs on to. */
        [writer endSessionAtSourceTime:filmEnd];

        dispatch_semaphore_t done = dispatch_semaphore_create(0);
        [writer finishWritingWithCompletionHandler:^{
            dispatch_semaphore_signal(done);
        }];
        dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
        CGColorSpaceRelease(space);
        if (writer.status != AVAssetWriterStatusCompleted) {
            Fail([NSString stringWithFormat:@"writing failed: %@", writer.error]);
        }
        printf("wrote %lu frames to %s\n", (unsigned long)files.count, outPath.UTF8String);
    }
    return 0;
}
